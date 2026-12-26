import { useEffect, useState } from 'react';
import { clinicalRecordsService as api } from '../../../services/clinicalRecordsService.js';
import SoapFields from '../components/SoapFields.jsx';
import Icd10Lookup from '../components/Icd10Lookup.jsx';
import { ClinicalFeedback, EncounterActions, NewEncounter, PatientAndEncounters, useClinicalWorkspace } from '../ClinicalWorkspace.jsx';
import { soapForm, soapPayload, soapSections } from '../clinicalData.js';
import { instant } from '../../operations/operationsData.js';

export default function SoapNoteEntryPage() {
  const w = useClinicalWorkspace();
  const [form, setForm] = useState(() => soapForm()), [diagnosis, setDiagnosis] = useState(null), [diagnosisType, setDiagnosisType] = useState('PRIMARY');
  const [validation, setValidation] = useState(''), [versions, setVersions] = useState(null), [versionPage, setVersionPage] = useState(1), [historyError, setHistoryError] = useState('');
  const [attachments, setAttachments] = useState([]), [attachmentError, setAttachmentError] = useState('');
  const dirty = w.ready && JSON.stringify(form) !== JSON.stringify(soapForm(w.encounter.soapNote));
  const editable = w.ready && w.canManage && !w.busy && !w.uncertain && w.encounter.status !== 'CANCELLED';
  const guard = () => !dirty || window.confirm('Discard unsaved clinical note changes?');
  useEffect(() => { if (w.encounter) { setForm(soapForm(w.encounter.soapNote)); setDiagnosis(null); setValidation(''); } }, [w.encounter]);
  useEffect(() => { setVersionPage(1); }, [w.encounterId]);
  useEffect(() => {
    let active = true; setVersions(null); setHistoryError('');
    if (!w.encounterId) return;
    api.soapVersions(w.encounterId, versionPage).then(rows => { if (active) setVersions(rows); }).catch(error => { if (active) setHistoryError(error.message); });
    return () => { active = false; };
  }, [w.encounterId, w.revision, versionPage]);
  useEffect(() => {
    let active = true; setAttachments([]); setAttachmentError('');
    if (!w.encounterId) return;
    api.attachments(w.encounterId).then(rows => { if (active) setAttachments(rows); }).catch(error => { if (active) setAttachmentError(error.message); });
    return () => { active = false; };
  }, [w.encounterId, w.revision]);

  return <div className="page-content clinical-page">
    <div className="page-header"><h1>Clinical Notes</h1><button type="button" className="secondary-action" disabled={w.busy} onClick={() => { if (guard()) w.navigate(w.recordsLink); }}>← Back to Clinical Records</button></div>
    <ClinicalFeedback workspace={w} /><PatientAndEncounters workspace={w} beforeChange={guard} />
    {w.ready ? <>
      <form onSubmit={event => { event.preventDefault(); setValidation(''); try { const payload = soapPayload(form, w.encounter.soapNote); if (!Object.keys(payload).length) { setValidation('No note changes to save.'); return; } w.run(() => api.saveSoap(w.encounterId, payload), 'Clinical note saved.'); } catch (error) { setValidation(error.message); } }}>
        <section className="clinical-card"><div className="clinical-card-header"><h2>Clinical Note</h2></div>{w.encounter.status === 'COMPLETED' && <p>This visit is completed. Further note changes are saved as revisions.</p>}<fieldset className="clinical-api-fieldset" disabled={!editable}><SoapFields value={form} onChange={(field, value) => setForm(current => ({ ...current, [field]: value }))} /></fieldset></section>
        {validation && <p className="clinical-feedback clinical-feedback-error" role="alert">{validation}</p>}
        {w.canManage && <div className="clinical-form-actions"><button className="primary-action" disabled={!editable}>Save Clinical Note</button><button type="button" className="secondary-action" disabled={!editable} onClick={() => setForm(soapForm(w.encounter.soapNote))}>Discard Changes</button></div>}
      </form>
      <section className="clinical-card"><div className="clinical-card-header"><h2>Recorded Diagnoses</h2></div>{w.encounter.diagnoses.map(row => <p key={row.id}>{row.code} — {row.description} · {row.diagnosisType}</p>)}{!w.encounter.diagnoses.length && <p>No diagnoses recorded.</p>}
        {w.canManage && <><Icd10Lookup value={diagnosis} onChange={setDiagnosis} disabled={!editable || dirty} /><label className="clinical-form-field">Diagnosis type<select value={diagnosisType} disabled={!editable || dirty} onChange={event => setDiagnosisType(event.target.value)}><option value="PRIMARY">Primary</option><option value="SECONDARY">Secondary</option></select></label><button type="button" className="secondary-action" disabled={!editable || !diagnosis || dirty} onClick={() => w.run(() => api.createDiagnosis(w.encounterId, { code: diagnosis.code, diagnosisType }), 'Diagnosis saved.')}>Add diagnosis</button>{dirty && <p>Save or discard note changes before adding a diagnosis.</p>}</>}
      </section>
      <section className="clinical-card"><div className="clinical-card-header"><h2>Visit Attachments</h2></div>{attachmentError ? <p role="alert">{attachmentError}</p> : attachments.length ? attachments.map(file => <p key={file.id}>{file.originalFileName} · {(Number(file.sizeBytes) / 1024).toFixed(1)} KB</p>) : <p>No saved attachment records.</p>}<p>Attachment upload and download are not enabled in this screen. Selecting a filename is not an upload.</p></section>
      <EncounterActions workspace={w} dirty={dirty} />
      <section className="clinical-card clinical-history-section clinical-api-history"><div className="clinical-card-header"><h2>Saved Note Revisions</h2></div>{historyError ? <p role="alert">{historyError}</p> : !versions ? <p role="status">Loading revisions…</p> : <>{!versions.data.length && <p>No note revisions saved yet.</p>}{versions.data.map(version => <details className="clinical-record-item" key={version.version}><summary>Version {version.version} · {instant(version.createdAt)} IST</summary>{soapSections.map(section => version[section.key] && <div key={section.key}><strong>{section.label}</strong><p>{version[section.key]}</p></div>)}<p>Saved by staff ID: {version.createdByUserId}</p></details>)}<div className="clinical-form-actions"><button disabled={versionPage <= 1} onClick={() => setVersionPage(value => value - 1)}>Newer revisions</button><span>{versions.meta.total} saved revisions · Page {versionPage}</span><button disabled={versionPage >= versions.meta.totalPages} onClick={() => setVersionPage(value => value + 1)}>Older revisions</button></div></>}
      </section>
    </> : !w.loading && !w.error && <NewEncounter workspace={w} />}
  </div>;
}
