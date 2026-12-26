export const soapSections = [{ key: 'subjective', label: 'Subjective' }, { key: 'objective', label: 'Objective' }, { key: 'assessment', label: 'Assessment' }, { key: 'plan', label: 'Plan' }];
export const soapForm = note => Object.fromEntries(soapSections.map(({ key }) => [key, note?.[key] || '']));
export function soapPayload(form, original) {
  if (!soapSections.some(({ key }) => form[key]?.trim())) throw new Error('Complete at least one SOAP section.');
  return Object.fromEntries(soapSections.filter(({ key }) => !original || form[key] !== (original[key] || '')).map(({ key }) => [key, form[key]]));
}
export function encounterPayload(patient, type, context) {
  if (!patient?.id || !['OPD', 'IPD'].includes(type)) throw new Error('Select a patient and an OPD or IPD context.');
  if (!context?.id || context.patientId !== patient.id) throw new Error('Select a visit belonging to this patient.');
  if (type === 'OPD' && !['SCHEDULED', 'COMPLETED'].includes(context.status)) throw new Error('Select a scheduled or completed appointment.');
  if (type === 'IPD' && context.status !== 'ADMITTED') throw new Error('Select an active admission.');
  return { patientId: patient.id, encounterType: type, [type === 'OPD' ? 'appointmentId' : 'ipdAdmissionId']: context.id };
}
export function prescriptionPayload(medicines, notes = '') {
  if (!medicines.length) throw new Error('Add at least one medicine.');
  return { notes: notes.trim(), items: medicines.map(item => {
    for (const field of ['medicationName', 'dosage', 'frequency', 'duration']) if (!item[field]?.trim()) throw new Error('Complete medicine name, dosage, frequency and duration.');
    if (item.quantity !== '' && item.quantity != null && (!/^\d+$/.test(String(item.quantity)) || !Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity) < 1)) throw new Error('Quantity must be a positive whole number.');
    return { medicationName: item.medicationName.trim(), dosage: item.dosage.trim(), frequency: item.frequency.trim(), duration: item.duration.trim(), ...(item.clinicalDrugId ? { clinicalDrugId: item.clinicalDrugId } : {}), ...(item.quantity !== '' && item.quantity != null ? { quantity: Number(item.quantity) } : {}), ...(item.route?.trim() ? { route: item.route.trim() } : {}), ...(item.instructions?.trim() ? { instructions: item.instructions.trim() } : {}) };
  }) };
}
