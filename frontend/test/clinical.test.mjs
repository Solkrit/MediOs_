import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { encounterPayload, soapForm, soapPayload, prescriptionPayload } from '../src/features/clinicalRecords/clinicalData.js';

test('encounters require real patient-matching visit contexts and preserve backend names', () => {
  assert.deepEqual(encounterPayload({ id: 'p' }, 'OPD', { id: 'a', patientId: 'p', status: 'SCHEDULED' }), { patientId: 'p', encounterType: 'OPD', appointmentId: 'a' });
  assert.deepEqual(encounterPayload({ id: 'p' }, 'IPD', { id: 'i', patientId: 'p', status: 'ADMITTED' }), { patientId: 'p', encounterType: 'IPD', ipdAdmissionId: 'i' });
  for (const context of [null, { id: 'a', patientId: 'other', status: 'SCHEDULED' }, { id: 'a', patientId: 'p', status: 'CANCELLED' }]) assert.throws(() => encounterPayload({ id: 'p' }, 'OPD', context));
});
test('SOAP edits preserve unchanged sections and explicitly clear changed fields', () => {
  const original = { subjective: 'Original', objective: 'Exam' }, form = soapForm(original);
  form.subjective = '';
  assert.deepEqual(soapPayload(form, original), { subjective: '' });
  assert.throws(() => soapPayload(soapForm()), /SOAP/);
});
test('prescriptions omit UI IDs, safety overrides and invented quantities', () => {
  const item = { id: 'ui', medicationName: 'User entered medicine', dosage: 'User entered dose', frequency: 'User entered frequency', duration: 'User entered duration', quantity: '', safetyOverrides: { reason: 'Must not be sent' } };
  assert.deepEqual(prescriptionPayload([item]).items[0], { medicationName: item.medicationName, dosage: item.dosage, frequency: item.frequency, duration: item.duration });
  assert.throws(() => prescriptionPayload([{ ...item, quantity: '1.5' }]), /Quantity/);
  assert.throws(() => prescriptionPayload([]), /medicine/);
});
test('clinical API uses persisted notes, revision history and diagnosis endpoints without retrying writes', async () => {
  globalThis.__clinicalCalls = [];
  const transport = `export async function authenticatedRequest(path, options) { globalThis.__clinicalCalls.push({path,options}); if(path.includes('blocked')) throw new Error('Prescription blocked by safety evaluation'); return {}; }`;
  const source = (await readFile(new URL('../src/services/clinicalRecordsService.js', import.meta.url), 'utf8')).replace("'./authService.js'", JSON.stringify(`data:text/javascript;base64,${Buffer.from(transport).toString('base64')}`));
  const { clinicalRecordsService: api } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  await api.encounters('patient'); await api.saveSoap('enc', { plan: 'Saved plan' }); await api.soapVersions('enc', 2); await api.createDiagnosis('enc', { code: 'USER-CODE' }); await api.cancelPrescription('rx');
  assert.equal(globalThis.__clinicalCalls[0].path, '/clinical/encounters?patientId=patient');
  assert.deepEqual(globalThis.__clinicalCalls[1], { path: '/clinical/encounters/enc/soap', options: { method: 'PATCH', body: { plan: 'Saved plan' } } });
  assert.equal(globalThis.__clinicalCalls[2].path, '/clinical/encounters/enc/soap/versions?page=2&limit=10');
  assert.equal(globalThis.__clinicalCalls[3].path, '/clinical/encounters/enc/diagnoses');
  assert.deepEqual(globalThis.__clinicalCalls[4].options.body, { status: 'CANCELLED' });
  await assert.rejects(api.createPrescription('blocked', { items: [] }), /blocked/);
  assert.equal(globalThis.__clinicalCalls.filter(call => call.path.includes('blocked')).length, 1);
});
test('safety-block responses retain findings without retaining unrelated server fields', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Prescription blocked by safety evaluation', code: 'PRESCRIPTION_SAFETY_BLOCKED', findings: [{ summary: 'Recorded finding', severity: 'HIGH', privateField: 'omit' }], privateField: 'omit' }), { status: 400 });
  const source = (await readFile(new URL('../src/services/apiService.js', import.meta.url), 'utf8')).replaceAll('import.meta.env', '({ VITE_API_BASE_URL: "http://localhost:3000" })');
  const { requestJson } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  await assert.rejects(requestJson('/clinical'), error => {
    assert.equal(error.status, 400); assert.deepEqual(error.details, { code: 'PRESCRIPTION_SAFETY_BLOCKED', findings: [{ summary: 'Recorded finding', severity: 'HIGH' }] }); return true;
  });
});
