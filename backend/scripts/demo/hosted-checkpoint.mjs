import {
  buildCheckpointFixture, insertCheckpointRows, snapshotExisting, assertExistingPreserved,
} from './checkpoint-fixture.mjs';

// The CLI validates the hosted URL before opening a transaction. This function
// also runs against the isolated test DB for rollback/preservation verification.
export async function seedHostedCheckpoint(tx, { day, passwordHash, checkOnly = false, now = new Date() }) {
  if (!checkOnly) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('hosted-checkpoint-demo-v1'))`;
  const hospital = await tx.hospital.findUnique({ where: { code: 'DEMO' } });
  // Existing demo tenants retain their stored name when the product is rebranded.
  if (!hospital || !['MediOS Demo Hospital', 'SwasthOS Demo Hospital'].includes(hospital.name)) throw new Error('The existing demo hospital (DEMO) is required. No hospital settings were changed.');
  const roles = Object.fromEntries((await tx.role.findMany({ where: { hospitalId: hospital.id } })).map(role => [role.name, role.id]));
  const plan = await tx.hospitalPlan.findFirst({
    where: { hospitalId: hospital.id, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], plan: { isActive: true } },
    orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }], include: { plan: { include: { features: true } } },
  });
  const enabled = new Set(plan?.plan.features.filter(feature => feature.enabled).map(feature => feature.featureKey));
  for (const feature of ['SCHEDULING', 'ATTENDANCE', 'IPD', 'EMERGENCY']) {
    if (!enabled.has(feature)) throw new Error(`The existing demo plan must enable ${feature}. No plan settings were changed.`);
  }
  if (await tx.hospitalDepartmentToggle.count({ where: { hospitalId: hospital.id, departmentKey: { in: ['IPD', 'EMERGENCY'] }, enabled: false } })) {
    throw new Error('IPD or Emergency is disabled. No department settings were changed.');
  }
  const numbers = await tx.ipdAdmission.findMany({ where: { hospitalId: hospital.id }, select: { admissionNumber: true } });
  const admissionNumberStart = numbers.reduce((max, row) => /^ADM-\d+$/.test(row.admissionNumber) ? Math.max(max, Number(row.admissionNumber.slice(4))) : max, 0) + 1;
  if (!checkOnly && !/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(passwordHash || '')) throw new Error('A private demo-account password is required. Existing passwords are never reset.');
  const fixture = buildCheckpointFixture({ hospitalId: hospital.id, roles, passwordHash: passwordHash || 'unused-read-only-check', day, now, admissionNumberStart });
  let changes = null, existingRowsVerified = null;
  if (!checkOnly) {
    const before = await snapshotExisting(tx);
    changes = await insertCheckpointRows(tx, fixture.rows);
    existingRowsVerified = await assertExistingPreserved(tx, before);
  }
  const branchId = fixture.summary.branchId;
  const counts = {};
  for (const [key, model] of Object.entries({ staff: 'user', patients: 'patient', appointments: 'appointment', beds: 'ipdBed', admissions: 'ipdAdmission', emergencies: 'emergencyVisit', attendanceRecords: 'attendance' })) {
    counts[key] = await tx[model].count({ where: { hospitalId: hospital.id, branchId } });
  }
  const presenters = await tx.user.findMany({ where: { branchId, email: { in: [fixture.summary.presenterEmail, fixture.summary.backupEmail] } }, select: { email: true, attendances: { where: { date: new Date(`${fixture.summary.attendanceDate}T00:00:00Z`) }, select: { id: true } } } });
  return {
    summary: fixture.summary, changes, existingRowsVerified, actual: counts,
    presenterAttendance: presenters.map(user => ({ email: user.email, readyForLiveClockIn: user.attendances.length === 0 })),
    checkOnly,
  };
}
