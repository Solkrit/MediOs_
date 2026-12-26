import { useEffect, useState } from 'react';
import { clinicalRecordsService as api } from '../../../services/clinicalRecordsService.js';
import { ClinicalFeedback, PatientAndEncounters, useClinicalWorkspace } from '../ClinicalWorkspace.jsx';
import { prescriptionPayload } from '../clinicalData.js';
import { instant } from '../../operations/operationsData.js';

const blankMedicine = () => ({ medicationName: '', clinicalDrugId: '', dosage: '', frequency: '', duration: '', route: '', quantity: '', instructions: '' });

function SafetyDetails({ prescription }) {
  const safety = prescription.safetyEvaluation;
  return <div className="clinical-api-history"><p>Interaction check at save: {safety ? safety.interactionAdapterStatus === 'OK' ? 'Provider available' : safety.interactionAdapterStatus === 'ERROR' ? 'Provider error — checks incomplete' : 'Unavailable — checks incomplete' : 'No saved safety evaluation'}</p>{safety?.findings?.map(finding => <p key={finding.id}><strong>{finding.severity}: </strong>{finding.summary}{finding.overridden ? ` · Override recorded: ${finding.overrideReason || 'Reason not recorded'}` : ''}</p>)}<p>Saved checks do not replace the prescriber’s clinical review.</p></div>;
}

export default function PrescriptionBuilderPage() {
  const w = useClinicalWorkspace();
  const [medicine, setMedicine] = useState(blankMedicine), [medicines, setMedicines] = useState([]), [notes, setNotes] = useState('');
  const [drugs, setDrugs] = useState([]), [drugError, setDrugError] = useState(''), [validation, setValidation] = useState('');
  const editable = w.ready && w.canManage && !w.busy && !w.uncertain && w.encounter.status !== 'CANCELLED';
  const dirty = medicines.length > 0 || Object.values(medicine).some(Boolean) || !!notes;
  const guard = () => !dirty || window.confirm('Discard the unsaved prescription?');
  useEffect(() => { setMedicine(blankMedicine()); setMedicines([]); setNotes(''); setValidation(''); }, [w.encounterId, w.patientId]);
  useEffect(() => {
    let active = true;
    api.drugs().then(rows => { if (!Array.isArray(rows)) throw new Error('Invalid drug catalogue response.'); if (active) setDrugs(rows); }).catch(error => { if (active) setDrugError(error.message); });
    return () => { active = false; };
  }, []);
  function addMedicine() {
    try { prescriptionPayload([medicine]); setMedicines(current => [...current, { ...medicine, id: crypto.randomUUID() }]); setMedicine(blankMedicine()); setValidation(''); }
    catch (error) { setValidation(error.message); }
  }

  return <div className="page-content clinical-page"><div className="page-header"><h1>Prescriptions</h1><button type="button" className="secondary-action" disabled={w.busy} onClick={() => { if (guard()) w.navigate(w.recordsLink); }}>← Back to Clinical Records</button></div>
    <ClinicalFeedback workspace={w} /><PatientAndEncounters workspace={w} beforeChange={guard} />
    {!w.ready && !w.loading && <p>Select an existing clinical visit above. Start a new visit from Clinical Notes when needed.</p>}
    {w.ready && <>
      <section className="clinical-card"><div className="clinical-card-header"><h2>Recorded Diagnoses</h2></div>{w.encounter.diagnoses.length ? w.encounter.diagnoses.map(row => <p key={row.id}>{row.code} — {row.description}</p>) : <p>No diagnoses recorded for this visit.</p>}<button className="secondary-action" disabled={w.busy} onClick={() => { if (guard()) w.navigate(w.link('notes')); }}>Open clinical note</button></section>
      {w.canManage && <form onSubmit={event => {
        event.preventDefault(); setValidation('');
        try { const body = prescriptionPayload(medicines, notes); w.run(() => api.createPrescription(w.encounterId, body), 'Prescription saved.', () => { setMedicines([]); setMedicine(blankMedicine()); setNotes(''); }); } catch (error) { setValidation(error.message); }
      }}><section className="clinical-card"><div className="clinical-card-header"><h2>Medicine Details</h2></div>
        <fieldset className="clinical-api-fieldset" disabled={!editable}>
          <div className="clinical-form-grid"><label className="clinical-form-field">Hospital drug catalogue<select value={medicine.clinicalDrugId} onChange={event => { const selected = drugs.find(row => row.id === event.target.value); setMedicine(current => ({ ...current, clinicalDrugId: selected?.id || '', medicationName: selected?.genericName || '', route: selected?.route || '' })); }}><option value="">Enter a medicine manually, or select a catalogue entry</option>{drugs.map(drug => <option key={drug.id} value={drug.id}>{[drug.genericName, drug.brandName, drug.strength, drug.dosageForm].filter(Boolean).join(' · ')}</option>)}</select></label>
            {[['medicationName', 'Medicine Name *'], ['dosage', 'Dosage *'], ['frequency', 'Frequency *'], ['duration', 'Duration *'], ['route', 'Route'], ['quantity', 'Quantity'], ['instructions', 'Instructions']].map(([field, title]) => <label className="clinical-form-field" key={field}>{title}<input type={field === 'quantity' ? 'number' : 'text'} min={field === 'quantity' ? 1 : undefined} step={field === 'quantity' ? 1 : undefined} value={medicine[field]} onChange={event => setMedicine(current => ({ ...current, [field]: event.target.value, ...(field === 'medicationName' ? { clinicalDrugId: '' } : {}) }))} /></label>)}</div>
          {drugError && <p role="alert">Drug catalogue unavailable: {drugError}</p>}<p>No dose, frequency or duration is suggested automatically. Manual medicine names may not resolve to the catalogue and safety checks may be incomplete.</p>
          <div className="clinical-form-actions"><button type="button" className="secondary-action" onClick={addMedicine}>+ Add Medicine</button></div>
          <div className="clinical-record-list">{medicines.map((item, index) => <div className="clinical-record-item" key={item.id}><div className="clinical-record-heading"><strong>{index + 1}. {item.medicationName}</strong><button type="button" className="clinical-text-button" onClick={() => setMedicines(current => current.filter(row => row.id !== item.id))}>Remove</button></div><p>{item.dosage} · {item.frequency} · {item.duration}{item.quantity ? ` · Quantity ${item.quantity}` : ''}</p><p>{item.instructions}</p></div>)}{!medicines.length && <p className="clinical-empty-state">No medicines added yet.</p>}</div>
          <label className="clinical-form-field">Prescription notes<textarea value={notes} onChange={event => setNotes(event.target.value)} /></label>
          {validation && <p role="alert">{validation}</p>}<div className="clinical-form-actions"><button className="primary-action" disabled={!medicines.length}>Save Prescription</button></div>
        </fieldset>
      </section></form>}
      <section className="clinical-card"><div className="clinical-card-header"><h2>Saved Prescriptions</h2></div>{!w.encounter.prescriptions.length && <p>No prescriptions saved for this encounter.</p>}{w.encounter.prescriptions.map(rx => <article className="clinical-record-item" key={rx.id}><div className="clinical-record-heading"><strong>{rx.id}</strong><span>{rx.status} · {instant(rx.createdAt)} IST</span></div>{rx.items.map(item => <p key={item.id}>{item.medicationName} — {[item.dosage, item.frequency, item.duration, item.route, item.quantity ? `Quantity ${item.quantity}` : ''].filter(Boolean).join(' · ')}{item.instructions ? ` · ${item.instructions}` : ''}</p>)}{rx.notes && <p>{rx.notes}</p>}<SafetyDetails prescription={rx} />{w.canManage && rx.status === 'ACTIVE' && <button className="secondary-action" disabled={w.busy || dirty || w.uncertain} onClick={() => { if (window.confirm('Cancel this prescription?')) w.run(() => api.cancelPrescription(rx.id), 'Prescription cancelled.'); }}>Cancel prescription</button>}</article>)}</section>
    </>}
  </div>;
}
