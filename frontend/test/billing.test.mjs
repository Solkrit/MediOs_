import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { invoiceForm, invoicePayload, previewTotals } from '../src/features/billing/billingData.js';

const form = () => ({ notes: '', placeOfSupplyStateCode: '36', items: [{ id: 'line', description: 'Consultation', quantity: '2', rate: '500.25', gst: '18', hsnSac: '999311' }] });

test('invoice creation uses a real patient and backend field names without trusting client totals', () => {
  const payload = invoicePayload({ patient: { id: 'patient' }, branchId: 'branch', form: form() });
  assert.deepEqual(payload, { patientId: 'patient', branchId: 'branch', notes: '', placeOfSupplyStateCode: '36', items: [{ description: 'Consultation', quantity: 2, unitPrice: 500.25, gstRate: 18, hsnSac: '999311', sortOrder: 0 }] });
  assert.throws(() => invoicePayload({ form: form() }), /registered patient/);
});

test('invalid prices, quantities and tax details cannot become a saved invoice', () => {
  for (const [field, value] of [['rate', ''], ['rate', '-1'], ['rate', '1.005'], ['rate', '1e3'], ['quantity', '1.5'], ['quantity', '0'], ['gst', '101'], ['hsnSac', '']]) {
    const invalid = form(); invalid.items[0][field] = value;
    assert.throws(() => invoicePayload({ patient: { id: 'patient' }, form: invalid }), `${field}=${value}`);
  }
  const missingPlace = form(); missingPlace.placeOfSupplyStateCode = '';
  assert.throws(() => invoicePayload({ patient: { id: 'patient' }, form: missingPlace }), /Place of supply/);
});

test('notes-only edits preserve catalogue snapshots and do not reprice saved lines', () => {
  const original = { notes: 'before', placeOfSupplyStateCode: '36', items: [{ id: 'item', description: 'Original catalogue snapshot', quantity: 1, unitPrice: '100.00', gstRate: '0', hsnSac: null, billingCatalogueItemId: 'catalogue' }] };
  const values = invoiceForm(original); values.notes = 'after';
  assert.deepEqual(invoicePayload({ original, form: values }), { notes: 'after' });
  values.items[0].rate = '200';
  assert.throws(() => invoicePayload({ original, form: values }), /Catalogue/);
});

test('an indicative tax preview never changes the original form items', () => {
  const values = form(), before = structuredClone(values);
  const totals = previewTotals(values.items);
  assert.equal(totals.subtotal, 1000.5);
  assert.equal(totals.tax, 180.09);
  assert.deepEqual(values, before);
});

test('billing transport uses actual endpoints, preserves filters and never marks an invoice paid locally', async () => {
  globalThis.__billingCalls = [];
  const transport = `export async function authenticatedRequest(path, options) { globalThis.__billingCalls.push({path,options}); if(path.includes('conflict')) throw new Error('Invoice changed'); return {}; }`;
  const source = (await readFile(new URL('../src/services/billingService.js', import.meta.url), 'utf8')).replace("'./authService.js'", JSON.stringify(`data:text/javascript;base64,${Buffer.from(transport).toString('base64')}`));
  const { billingService: api } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  await api.list({ status: 'DRAFT', branchId: '', page: 2 });
  await api.create({ patientId: 'patient', items: [] });
  await api.changeStatus('invoice', 'ISSUED');
  await api.payments('invoice'); await api.reconciliation('invoice');
  assert.equal(globalThis.__billingCalls[0].path, '/invoices?status=DRAFT&page=2');
  assert.equal(globalThis.__billingCalls[1].options.method, 'POST');
  assert.deepEqual(globalThis.__billingCalls[2], { path: '/invoices/invoice/status', options: { method: 'PATCH', body: { status: 'ISSUED' } } });
  assert.equal(globalThis.__billingCalls[3].path, '/invoices/invoice/payments');
  assert.equal(globalThis.__billingCalls[4].path, '/invoices/invoice/reconciliation');
  assert.throws(() => api.changeStatus('invoice', 'PAID'), /payment workflow/);
  await assert.rejects(api.update('conflict', { notes: 'change' }), /Invoice changed/);
  assert.equal(globalThis.__billingCalls.filter(call => call.path.includes('conflict')).length, 1);
});
