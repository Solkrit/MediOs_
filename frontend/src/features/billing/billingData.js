export const invoiceStatuses = ['DRAFT', 'ISSUED', 'PAID', 'CANCELLED'];
export const blankInvoiceItem = () => ({ id: crypto.randomUUID(), description: '', quantity: '1', rate: '', gst: '0', hsnSac: '' });
export const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value || 0));

function decimal(value, name, { min = 0, max = Infinity, integer = false } = {}) {
  const raw = String(value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error(`${name} must be a non-negative number with at most two decimal places.`);
  const number = Number(raw);
  if (!Number.isFinite(number) || number < min || number > max || (integer && !Number.isSafeInteger(number))) throw new Error(`Enter a valid ${name.toLowerCase()}.`);
  return number;
}

export function invoiceItems(items) {
  if (!items.length) throw new Error('Add at least one invoice item.');
  return items.map((item, sortOrder) => {
    const quantity = decimal(item.quantity, 'Quantity', { min: 1, integer: true });
    const unitPrice = decimal(item.rate, 'Rate');
    const gstRate = decimal(item.gst, 'GST rate', { max: 100 });
    const description = item.description.trim(), hsnSac = item.hsnSac.trim();
    if (!description) throw new Error('Enter a description for every item.');
    if (gstRate > 0 && !/^[A-Za-z0-9]{4,8}$/.test(hsnSac)) throw new Error('Taxed items require a 4–8 character HSN/SAC code.');
    return { description, quantity, unitPrice, gstRate, sortOrder, ...(hsnSac ? { hsnSac } : {}) };
  });
}

export function invoiceForm(invoice) {
  return {
    notes: invoice?.notes || '', placeOfSupplyStateCode: invoice?.placeOfSupplyStateCode || '',
    items: invoice ? invoice.items.map(item => ({ id: item.id, description: item.description, quantity: String(item.quantity), rate: String(item.unitPrice), gst: String(item.gstRate), hsnSac: item.hsnSac || '' })) : [blankInvoiceItem()],
  };
}

export function invoicePayload({ patient, branchId, form, original }) {
  if (!original && !patient?.id) throw new Error('Select a registered patient.');
  const payload = original ? {} : { patientId: patient.id, ...(branchId ? { branchId } : {}) };
  const initial = original && invoiceForm(original);
  if (!original || form.notes !== initial.notes) payload.notes = form.notes.trim();
  // Leave saved catalogue snapshots untouched on an unrelated notes edit.
  if (!original || JSON.stringify(form.items) !== JSON.stringify(initial.items)) {
    if (original?.items.some(item => item.billingCatalogueItemId)) throw new Error('Catalogue invoice lines cannot be replaced from this editor.');
    payload.items = invoiceItems(form.items);
  }
  const place = form.placeOfSupplyStateCode.trim();
  if (place && !/^(0[1-9]|[1-3][0-7])$/.test(place)) throw new Error('Enter a valid two-digit place-of-supply state code (01–37).');
  if (payload.items?.some(item => item.gstRate > 0) && !place) throw new Error('Place of supply is required for taxed items.');
  if (!original || place !== initial.placeOfSupplyStateCode) {
    if (!place && original?.placeOfSupplyStateCode) throw new Error('The backend does not support clearing place of supply.');
    if (place) payload.placeOfSupplyStateCode = place;
  }
  return payload;
}

export function previewTotals(items) {
  // Indicative preview only. Persisted totals and GST split come from the API.
  const totals = items.reduce((sum, item) => {
    const amount = Number(item.quantity) * Number(item.rate);
    const tax = amount * Number(item.gst) / 100;
    return Number.isFinite(amount) && Number.isFinite(tax) ? { subtotal: sum.subtotal + amount, tax: sum.tax + tax } : sum;
  }, { subtotal: 0, tax: 0 });
  return { ...totals, total: totals.subtotal + totals.tax };
}
