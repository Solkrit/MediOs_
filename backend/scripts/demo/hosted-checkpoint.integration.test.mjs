import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { assertLocalDemoTarget } from './checkpoint-fixture.mjs';
import { seedHostedCheckpoint } from './hosted-checkpoint.mjs';
const { initializeHostedDemo } = createRequire(import.meta.url)('../../src/seed/hosted-demo-bootstrap.ts');

test('hosted checkpoint preserves the demo admin and live edits, seeds all six areas, and leaves presenter clock-in unused',
  { skip: process.env.REQUIRE_TEST_DATABASE !== 'true', timeout: 60000 }, async () => {
    const target = assertLocalDemoTarget(process.env.DATABASE_URL, { allowTest: true, nodeEnv: 'test' });
    assert.equal(target.database, 'medios_test');
    const prisma = new PrismaClient();
    const rollback = new Error('Intentional test rollback');
    const hash = await bcrypt.hash('isolated-hosted-demo-password', 12);
    try {
      await assert.rejects(prisma.$transaction(async tx => {
        const suffix = randomUUID();
        await tx.hospital.updateMany({ where: { code: 'DEMO' }, data: { code: `OLD-DEMO-${suffix}` } });
        await tx.plan.updateMany({ where: { code: 'GROWTH' }, data: { code: `OLD-GROWTH-${suffix}` } });
        const hospital = await initializeHostedDemo(tx, hash);
        const admin = await tx.user.findUniqueOrThrow({ where: { hospitalId_email: { hospitalId: hospital.hospitalId, email: 'admin@test.com' } } });
        const first = await seedHostedCheckpoint(tx, { day: '2026-12-22', passwordHash: hash });
        assert.deepEqual(first.actual, { staff: 8, patients: 12, appointments: 9, beds: 10, admissions: 6, emergencies: 4, attendanceRecords: 6 });
        assert.ok(first.existingRowsVerified > 0);
        assert.equal(first.presenterAttendance.length, 2);
        assert.ok(first.presenterAttendance.every(user => user.readyForLiveClockIn));
        assert.deepEqual(await tx.user.findUnique({ where: { id: admin.id } }), admin);
        await tx.hospital.update({ where: { id: hospital.hospitalId }, data: { name: 'MediOS Demo Hospital' } });
        await tx.appointment.update({ where: { id: first.summary.live.rescheduleAppointmentId }, data: { notes: 'Preserve this rehearsal edit', status: 'COMPLETED' } });
        const second = await seedHostedCheckpoint(tx, { day: '2026-12-22', passwordHash: hash });
        assert.deepEqual(second.changes.created, {});
        assert.equal((await tx.appointment.findUniqueOrThrow({ where: { id: first.summary.live.rescheduleAppointmentId } })).notes, 'Preserve this rehearsal edit');
        const check = await seedHostedCheckpoint(tx, { day: '2026-12-22', checkOnly: true });
        assert.equal(check.changes, null); assert.equal(check.checkOnly, true);
        assert.deepEqual(check.actual, first.actual);
        assert.deepEqual(await tx.user.findUnique({ where: { id: admin.id } }), admin);
        await tx.hospitalPlan.updateMany({ where: { hospitalId: hospital.hospitalId }, data: { isActive: false } });
        await assert.rejects(seedHostedCheckpoint(tx, { day: '2026-12-23', passwordHash: hash }), /existing demo plan/);
        throw rollback;
      }, { maxWait: 10000, timeout: 55000 }), error => error === rollback);
    } finally { await prisma.$disconnect(); }
  });
