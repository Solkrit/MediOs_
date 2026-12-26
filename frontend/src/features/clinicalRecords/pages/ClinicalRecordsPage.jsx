import { ClinicalFeedback, NewEncounter, PatientAndEncounters, useClinicalWorkspace } from '../ClinicalWorkspace.jsx';
import { soapSections } from '../clinicalData.js';
import { instant } from '../../operations/operationsData.js';

export default function ClinicalRecordsPage() {
  const w = useClinicalWorkspace();
  return <div className="page-content clinical-page">
    <div className="page-header"><div><h1>Clinical Records</h1><p>Manage saved clinical visits, notes and prescriptions.</p></div></div>
    <div className="clinical-records-options"><button type="button" className="clinical-record-option" onClick={() => w.navigate(w.link('notes'))}><h2>Clinical Notes</h2><p>Record symptoms, examination findings, diagnoses and treatment plans.</p><span className="clinical-record-option-link">Open Clinical Notes →</span></button><button type="button" className="clinical-record-option" onClick={() => w.navigate(w.link('prescriptions'))}><h2>Prescriptions</h2><p>Create and review saved patient prescriptions.</p><span className="clinical-record-option-link">Open Prescriptions →</span></button></div>
    <ClinicalFeedback workspace={w} /><PatientAndEncounters workspace={w} />
    {w.ready && <section className="clinical-card clinical-api-history"><div className="clinical-card-header"><h2>Saved Clinical Note</h2><button className="secondary-action" onClick={() => w.navigate(w.link('notes'))}>Open note and revisions</button></div>{w.encounter.soapNote ? <>{soapSections.map(section => w.encounter.soapNote[section.key] && <div className="clinical-record-item" key={section.key}><strong>{section.label}</strong><p>{w.encounter.soapNote[section.key]}</p></div>)}<p>Last saved: {instant(w.encounter.soapNote.updatedAt)} IST</p></> : <p>No SOAP note saved for this encounter.</p>}<h3>Recorded diagnoses</h3>{w.encounter.diagnoses.length ? w.encounter.diagnoses.map(row => <p key={row.id}>{row.code} — {row.description} · {row.diagnosisType}</p>) : <p>No diagnoses recorded.</p>}<p>{w.encounter.prescriptions.length} saved prescriptions.</p></section>}
    <NewEncounter workspace={w} />
  </div>;
}
