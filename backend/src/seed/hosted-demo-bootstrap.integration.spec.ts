import { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import {
  assertApprovedTestDatabaseActive,
  assertApprovedTestDatabaseConfiguredUrl,
} from '../../test/support/isolated-test-database.util';
import { GLOBAL_PERMISSION_CATALOGUE } from '../roles/permission-catalogue';
import { GROWTH_FEATURES } from '../plans/plan-bootstrap.util';
import {
  initializeHostedDemo,
  inspectHostedDemo,
} from './hosted-demo-bootstrap';

describe('hosted demo bootstrap (isolated database only)', () => {
  let prisma: PrismaClient;
  let hash: string;
  const rollback = new Error('ROLLBACK_TEST_ONLY');

  beforeAll(async () => {
    const url = assertApprovedTestDatabaseConfiguredUrl(
      process.env.DATABASE_URL,
    );
    await assertApprovedTestDatabaseActive(url);
    prisma = new PrismaClient({ datasources: { db: { url } } });
    hash = await bcrypt.hash('hosted-demo-test-password', 12);
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function inRollback(
    fn: (tx: Prisma.TransactionClient) => Promise<void>,
  ) {
    try {
      await prisma.$transaction(
        async (tx) => {
          // Temporarily move any existing test fixtures out of the fixed demo
          // namespace. The surrounding transaction always rolls this back.
          const suffix = randomUUID();
          await tx.hospital.updateMany({
            where: { code: 'DEMO' },
            data: { code: `OLD-DEMO-${suffix}` },
          });
          await tx.plan.updateMany({
            where: { code: 'GROWTH' },
            data: { code: `OLD-GROWTH-${suffix}` },
          });
          await fn(tx);
          throw rollback;
        },
        { timeout: 60000 },
      );
    } catch (error) {
      if (error !== rollback) throw error;
    }
  }

  it('creates a usable admin, preserves other data, and reruns without resetting anything', async () => {
    const countsBefore = await Promise.all([
      prisma.hospital.count(),
      prisma.user.count(),
      prisma.plan.count(),
    ]);
    await inRollback(async (tx) => {
      const existingUsers = await tx.user.findMany({ orderBy: { id: 'asc' } });
      const existingPermissions = await tx.permission.findMany({
        orderBy: { id: 'asc' },
      });
      expect(await inspectHostedDemo(tx)).toBeNull();
      const created = await initializeHostedDemo(tx, hash);
      expect(created).toMatchObject({
        created: true,
        hospitalCode: 'DEMO',
        adminEmail: 'admin@test.com',
        adminReady: true,
        planCode: 'GROWTH',
        demoFeaturesReady: true,
      });
      const admin = await tx.user.findUniqueOrThrow({
        where: {
          hospitalId_email: {
            hospitalId: created.hospitalId,
            email: 'admin@test.com',
          },
        },
        include: { role: { include: { permissions: true } } },
      });
      expect(admin.branchId).toBeNull();
      expect(admin.role.name).toBe('ADMIN');
      expect(admin.role.permissions).toHaveLength(
        GLOBAL_PERMISSION_CATALOGUE.length,
      );
      expect(
        await bcrypt.compare('hosted-demo-test-password', admin.passwordHash),
      ).toBe(true);
      expect(
        await tx.branch.findFirst({
          where: { hospitalId: created.hospitalId },
        }),
      ).toMatchObject({ code: 'MAIN', isActive: true });
      expect(
        await tx.user.findMany({
          where: { id: { in: existingUsers.map((row) => row.id) } },
          orderBy: { id: 'asc' },
        }),
      ).toEqual(existingUsers);
      expect(
        await tx.permission.findMany({
          where: { id: { in: existingPermissions.map((row) => row.id) } },
          orderBy: { id: 'asc' },
        }),
      ).toEqual(existingPermissions);

      const before = await Promise.all([
        tx.hospital.findMany(),
        tx.user.findMany(),
        tx.role.findMany(),
        tx.rolePermission.findMany(),
        tx.hospitalPlan.findMany(),
        tx.plan.findMany(),
        tx.planFeature.findMany(),
        tx.auditLog.findMany(),
      ]);
      expect(
        await initializeHostedDemo(tx, 'not-a-reset-password-hash'),
      ).toMatchObject({ created: false, adminReady: true });
      const after = await Promise.all([
        tx.hospital.findMany(),
        tx.user.findMany(),
        tx.role.findMany(),
        tx.rolePermission.findMany(),
        tx.hospitalPlan.findMany(),
        tx.plan.findMany(),
        tx.planFeature.findMany(),
        tx.auditLog.findMany(),
      ]);
      expect(after).toEqual(before);
      await tx.user.update({
        where: { id: admin.id },
        data: { status: 'INACTIVE' },
      });
      await expect(initializeHostedDemo(tx, hash)).rejects.toThrow(
        'DEMO already exists',
      );
      expect(
        (await tx.user.findUniqueOrThrow({ where: { id: admin.id } })).status,
      ).toBe('INACTIVE');
    });
    expect(
      await Promise.all([
        prisma.hospital.count(),
        prisma.user.count(),
        prisma.plan.count(),
      ]),
    ).toEqual(countsBefore);
  });

  it('refuses an existing incomplete hospital without assigning an admin', async () => {
    await inRollback(async (tx) => {
      const hospital = await tx.hospital.create({
        data: { code: 'DEMO', name: 'Existing hospital' },
      });
      await expect(initializeHostedDemo(tx, hash)).rejects.toThrow(
        'DEMO already exists',
      );
      expect(await tx.user.count({ where: { hospitalId: hospital.id } })).toBe(
        0,
      );
      expect(await tx.role.count({ where: { hospitalId: hospital.id } })).toBe(
        0,
      );
      expect(
        (await tx.hospital.findUniqueOrThrow({ where: { id: hospital.id } }))
          .name,
      ).toBe('Existing hospital');
    });
  });

  it('refuses to enable or replace an existing disabled shared plan', async () => {
    await inRollback(async (tx) => {
      const plan = await tx.plan.create({
        data: { code: 'GROWTH', name: 'Existing custom plan', isActive: false },
      });
      await expect(initializeHostedDemo(tx, hash)).rejects.toThrow(
        'Existing GROWTH plan',
      );
      expect(
        await tx.hospital.findUnique({ where: { code: 'DEMO' } }),
      ).toBeNull();
      expect(await tx.plan.findUnique({ where: { id: plan.id } })).toEqual(
        plan,
      );
    });
  });

  it('reuses a compatible shared Growth plan without changing its configuration', async () => {
    await inRollback(async (tx) => {
      const plan = await tx.plan.create({
        data: {
          code: 'GROWTH',
          name: 'Existing custom Growth',
          description: 'Keep this description',
          features: {
            create: GROWTH_FEATURES.map((featureKey) => ({
              featureKey,
              enabled: true,
            })),
          },
        },
        include: { features: true },
      });
      const result = await initializeHostedDemo(tx, hash);
      expect(result).toMatchObject({ created: true, demoFeaturesReady: true });
      expect(
        await tx.plan.findUnique({
          where: { id: plan.id },
          include: { features: true },
        }),
      ).toEqual(plan);
      expect(
        await tx.hospitalPlan.findFirst({
          where: { hospitalId: result.hospitalId },
        }),
      ).toMatchObject({ planId: plan.id });
    });
  });
});
