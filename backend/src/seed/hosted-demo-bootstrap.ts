import type { Prisma } from '@prisma/client';
import { ALL_FEATURE_KEYS } from '../plans/feature-keys';
import { GROWTH_FEATURES, PLAN_CODES } from '../plans/plan-bootstrap.util';
import { GLOBAL_PERMISSION_CATALOGUE } from '../roles/permission-catalogue';
import { DEFAULT_ROLE_TEMPLATES } from '../roles/role-templates';

export const HOSTED_DEMO = {
  code: 'DEMO',
  name: 'SwasthOS Demo Hospital',
  adminEmail: 'admin@test.com',
  adminName: 'Demo Admin',
} as const;

export class HostedDemoSetupError extends Error {}

/** Validate a hosted target without ever including credentials in errors. */
export function validateNeonDemoTarget(value: string): {
  host: string;
  database: string;
} {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new HostedDemoSetupError(
      'Enter a valid Neon PostgreSQL connection string.',
    );
  }
  const database = decodeURIComponent(url.pathname.slice(1));
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !/^ep-[a-z0-9.-]+\.neon\.tech$/i.test(url.hostname) ||
    !database ||
    database.includes('/') ||
    !url.username ||
    !url.password ||
    url.hash ||
    !['require', 'verify-full'].includes(url.searchParams.get('sslmode') || '')
  ) {
    throw new HostedDemoSetupError(
      'Use the Neon connection string with credentials and sslmode=require (or verify-full).',
    );
  }
  // Keep the existing single DATABASE_URL deployment configuration: use the
  // same direct connection copied to Render, not a different pooled endpoint.
  if (url.hostname.includes('-pooler.')) {
    throw new HostedDemoSetupError(
      'Turn connection pooling OFF in Neon and copy the direct connection string used by Render.',
    );
  }
  return { host: url.hostname, database };
}

export async function inspectHostedDemo(tx: Prisma.TransactionClient) {
  const hospital = await tx.hospital.findUnique({
    where: { code: HOSTED_DEMO.code },
  });
  if (!hospital) return null;
  const admin = await tx.user.findUnique({
    where: {
      hospitalId_email: {
        hospitalId: hospital.id,
        email: HOSTED_DEMO.adminEmail,
      },
    },
    select: {
      id: true,
      status: true,
      role: {
        select: {
          name: true,
          permissions: { select: { permission: { select: { name: true } } } },
        },
      },
    },
  });
  const now = new Date();
  const plan = await tx.hospitalPlan.findFirst({
    where: {
      hospitalId: hospital.id,
      isActive: true,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
    include: { plan: { include: { features: true } } },
  });
  const permissions = new Set(
    admin?.role.permissions.map((row) => row.permission.name),
  );
  const features = new Set(
    plan?.plan.features
      .filter((row) => row.enabled)
      .map((row) => row.featureKey),
  );
  return {
    hospitalId: hospital.id,
    hospitalCode: hospital.code,
    hospitalName: hospital.name,
    adminEmail: HOSTED_DEMO.adminEmail,
    adminExists: !!admin,
    adminReady:
      admin?.status === 'ACTIVE' &&
      admin.role.name === 'ADMIN' &&
      GLOBAL_PERMISSION_CATALOGUE.every((entry) => permissions.has(entry.name)),
    planCode: plan?.plan.code ?? null,
    demoFeaturesReady:
      !!plan?.plan.isActive &&
      GROWTH_FEATURES.every((key) => features.has(key)),
  };
}

/** Called only inside a transaction. Never repairs or resets an existing tenant. */
export async function initializeHostedDemo(
  tx: Prisma.TransactionClient,
  passwordHash: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('SwasthOS-hosted-demo-bootstrap-v1'))`;
  const existing = await inspectHostedDemo(tx);
  if (existing) {
    if (!existing.adminReady || !existing.demoFeaturesReady) {
      throw new HostedDemoSetupError(
        'DEMO already exists but is not fully configured. Nothing was changed. Review its existing admin, permissions and plan before proceeding.',
      );
    }
    return { ...existing, created: false };
  }
  if (!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(passwordHash)) {
    throw new HostedDemoSetupError(
      'A bcrypt cost-12 password hash is required for the new admin.',
    );
  }

  // Shared catalogue rows are create-only: do not rewrite descriptions, plans,
  // feature flags, or subscriptions that another hospital might already use.
  await tx.permission.createMany({
    data: [...GLOBAL_PERMISSION_CATALOGUE],
    skipDuplicates: true,
  });
  let plan = await tx.plan.findUnique({
    where: { code: PLAN_CODES.GROWTH },
    include: { features: true },
  });
  if (plan) {
    const enabled = new Set(
      plan.features.filter((row) => row.enabled).map((row) => row.featureKey),
    );
    if (!plan.isActive || !GROWTH_FEATURES.every((key) => enabled.has(key))) {
      throw new HostedDemoSetupError(
        'Existing GROWTH plan does not enable the demo features. Nothing was changed. Review the plan separately.',
      );
    }
  } else {
    plan = await tx.plan.create({
      data: {
        code: PLAN_CODES.GROWTH,
        name: 'Growth',
        description:
          'Adds pharmacy, diagnostics, reporting, insurance, IPD, emergency, and patient engagement',
        features: {
          create: ALL_FEATURE_KEYS.map((featureKey) => ({
            featureKey,
            enabled: GROWTH_FEATURES.includes(featureKey),
          })),
        },
      },
      include: { features: true },
    });
  }
  const hospital = await tx.hospital.create({
    data: { code: HOSTED_DEMO.code, name: HOSTED_DEMO.name },
  });
  await tx.branch.create({
    data: { hospitalId: hospital.id, name: 'Main Branch', code: 'MAIN' },
  });
  const permissions = await tx.permission.findMany({
    where: {
      name: { in: GLOBAL_PERMISSION_CATALOGUE.map((entry) => entry.name) },
    },
    select: { id: true, name: true },
  });
  let adminRoleId: string | undefined;
  for (const template of DEFAULT_ROLE_TEMPLATES) {
    const role = await tx.role.create({
      data: {
        hospitalId: hospital.id,
        name: template.name,
        description: template.description,
        permissions: {
          create: permissions
            .filter(
              (permission) =>
                template.name === 'ADMIN' ||
                template.permissions.includes(permission.name),
            )
            .map((permission) => ({ permissionId: permission.id })),
        },
      },
    });
    if (template.name === 'ADMIN') adminRoleId = role.id;
  }
  if (!adminRoleId)
    throw new HostedDemoSetupError('The ADMIN role template is missing.');
  const admin = await tx.user.create({
    data: {
      hospitalId: hospital.id,
      roleId: adminRoleId,
      name: HOSTED_DEMO.adminName,
      email: HOSTED_DEMO.adminEmail,
      passwordHash,
      status: 'ACTIVE',
    },
  });
  await tx.hospitalPlan.create({
    data: { hospitalId: hospital.id, planId: plan.id },
  });
  await tx.auditLog.create({
    data: {
      hospitalId: hospital.id,
      userId: admin.id,
      action: 'HOSTED_DEMO_INITIALIZED',
      entity: 'Hospital',
      entityId: hospital.id,
      metadata: { adminEmail: HOSTED_DEMO.adminEmail, planCode: plan.code },
    },
  });
  return { ...(await inspectHostedDemo(tx))!, created: true };
}
