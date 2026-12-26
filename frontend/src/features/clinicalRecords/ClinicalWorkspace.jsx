import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { clinicalRecordsService as api } from '../../services/clinicalRecordsService.js';
import { patientCrmService } from '../../services/patientCrmService.js';
import { schedulingService } from '../../services/schedulingService.js';
import { ipdService } from '../../services/ipdService.js';
import { PatientPicker } from '../operations/OperationsShared.jsx';
import { instant, personName } from '../operations/operationsData.js';
import { encounterPayload } from './clinicalData.js';
import './clinical.css';

export function useClinicalWorkspace() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const encounterId = params.get('encounterId') || '', patientId = params.get('patientId') || '';
  const [patient, setPatient] = useState(null), [encounter, setEncounter] = useState(null);
  const [encounters, setEncounters] = useState([]), [loading, setLoading] = useState(false), [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState(''), [listError, setListError] = useState('');
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [notice, setNotice] = useState(''), [actionError, setActionError] = useState(null);
  const [revision, setRevision] = useState(0);
  const pending = useRef(false);
  const canManage = user.permissions.includes('clinical:manage');
  const canFindPatients = user.permissions.includes('patients:read');
  const effectivePatientId = encounter?.patientId || patientId;

  useEffect(() => {
    let active = true; setEncounter(null); setError('');
    if (!encounterId) { setLoading(false); return; }
    setLoading(true);
    api.encounter(encounterId).then(saved => {
      if (!saved?.id || !saved.patient) throw new Error('Invalid encounter response.');
      if (active) { setEncounter(saved); setPatient(saved.patient); }
    }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [encounterId, revision]);

  useEffect(() => {
    if (encounterId || !patientId || !canFindPatients) { if (!patientId && !encounterId) setPatient(null); return; }
    let active = true; setPatient(null);
    patientCrmService.get(patientId).then(value => { if (active) setPatient(value); }).catch(error => { if (active) setListError(error.message); });
    return () => { active = false; };
  }, [patientId, encounterId, canFindPatients]);

  useEffect(() => {
    let active = true; setEncounters([]); setListError('');
    if (!effectivePatientId) { setListLoading(false); return; }
    setListLoading(true);
    api.encounters(effectivePatientId).then(rows => {
      if (!Array.isArray(rows)) throw new Error('Invalid clinical encounter list.');
      if (active) setEncounters(rows);
    }).catch(error => { if (active) setListError(error.message); }).finally(() => { if (active) setListLoading(false); });
    return () => { active = false; };
  }, [effectivePatientId, revision]);

  function refresh() { if (pending.current) return; setUncertain(false); setActionError(null); setRevision(value => value + 1); }
  function selectPatient(selected) { if (pending.current) return; setPatient(selected); setEncounter(null); setNotice(''); setActionError(null); setUncertain(false); setParams({ patientId: selected.id }); }
  function selectEncounter(id) { if (pending.current) return; setNotice(''); setActionError(null); setUncertain(false); setParams({ ...(effectivePatientId ? { patientId: effectivePatientId } : {}), encounterId: id }); }
  async function run(operation, message, after) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setActionError(null); setNotice('');
    try { const result = await operation(); setNotice(message); after?.(result); setRevision(value => value + 1); return result; }
    catch (error) { setActionError(error); if (!error.status || error.status >= 500) setUncertain(true); }
    finally { pending.current = false; setBusy(false); }
  }
  const link = (page, id = encounterId) => `/staff/clinical-records/${page}?${new URLSearchParams({ ...(effectivePatientId ? { patientId: effectivePatientId } : {}), ...(id ? { encounterId: id } : {}) })}`;
  const recordsLink = `/staff/clinical-records?${new URLSearchParams({ ...(effectivePatientId ? { patientId: effectivePatientId } : {}), ...(encounterId ? { encounterId } : {}) })}`;
  return { user, patient, encounter, encounters, encounterId, patientId: effectivePatientId, canManage, canFindPatients, loading, listLoading, error, listError, busy, uncertain, notice, actionError, revision, refresh, selectPatient, selectEncounter, run, navigate, link, recordsLink, ready: !!encounter && encounter.id === encounterId && !loading && !error };
}

export function ClinicalFeedback({ workspace: w }) {
  return <>{w.notice && <p className="clinical-feedback clinical-feedback-success" role="status">{w.notice}</p>}{w.actionError && <div className="clinical-feedback clinical-feedback-error" role="alert"><p>{w.actionError.message}</p>{w.actionError.details?.findings?.map((finding, index) => <p key={index}>{finding.severity}: {finding.summary}</p>)}</div>}{w.uncertain && <p role="alert">The save result could not be confirmed. Reload the saved encounter and inspect its records before trying another write.</p>}</>;
}

export function PatientAndEncounters({ workspace: w, beforeChange = () => true }) {
  return <section className="clinical-card">
    <div className="clinical-card-header"><h2>Patient and Visit</h2><button type="button" className="secondary-action" disabled={w.busy || w.loading} onClick={() => { if (beforeChange()) w.refresh(); }}>Refresh records</button></div>
    {w.canFindPatients ? <PatientPicker selected={w.patient} disabled={w.busy || w.loading} onSelect={patient => { if (beforeChange()) w.selectPatient(patient); }} /> : <p>Patient-search permission is required to browse patients. An existing encounter link can still be opened with clinical-read permission.</p>}
    {w.patient && <><p><strong>{personName(w.patient)}</strong> · Patient ID: {w.patient.id}</p><p>Recorded allergies: {w.patient.allergies?.join(', ') || 'None recorded'}</p></>}
    {w.listLoading ? <p role="status">Loading clinical visits…</p> : w.listError ? <p role="alert">{w.listError}</p> : w.patientId ? <label className="clinical-form-field">Saved encounter<select disabled={w.busy || w.loading} value={w.encounterId} onChange={event => { if (beforeChange()) w.selectEncounter(event.target.value); }}><option value="">Select a clinical visit</option>{w.encounters.map(row => <option key={row.id} value={row.id}>{row.encounterType} · {instant(row.startedAt)} · {row.status} · {row.id.slice(0, 8)}</option>)}</select></label> : <p>Select a registered patient to view their clinical visits.</p>}
    {w.loading && <p role="status">Loading encounter…</p>}{w.error && <p role="alert">{w.error}</p>}
    {w.ready && <p>Encounter: {w.encounter.id} · {w.encounter.encounterType} · {w.encounter.status} · Recorded provider: {w.encounter.provider?.name || 'Not recorded'}</p>}
  </section>;
}

export function NewEncounter({ workspace: w }) {
  const [type, setType] = useState('OPD'), [contexts, setContexts] = useState([]), [contextId, setContextId] = useState('');
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  const allowed = w.user.permissions.includes(type === 'OPD' ? 'scheduling:read' : 'ipd:read');
  useEffect(() => {
    let active = true; setContexts([]); setContextId(''); setError('');
    if (!w.patientId || !allowed) { setLoading(false); return; }
    setLoading(true);
    const request = type === 'OPD' ? schedulingService.appointments({ patientId: w.patientId }) : ipdService.admissions({ patientId: w.patientId, status: 'ADMITTED' });
    request.then(rows => { if (!Array.isArray(rows)) throw new Error('Invalid visit list.'); if (active) setContexts(rows.filter(row => type === 'OPD' ? ['SCHEDULED', 'COMPLETED'].includes(row.status) : row.status === 'ADMITTED')); }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [w.patientId, type, allowed, w.revision]);
  if (!w.canManage || !w.patientId) return null;
  return <section className="clinical-card"><div className="clinical-card-header"><h2>Start a Clinical Visit</h2></div><p>Select an existing appointment or active admission. You will be recorded as the encounter provider.</p>
    <div className="clinical-form-grid"><label className="clinical-form-field">Visit type<select disabled={w.busy} value={type} onChange={event => setType(event.target.value)}><option value="OPD">OPD</option><option value="IPD">IPD</option></select></label><label className="clinical-form-field">Appointment or admission<select disabled={!allowed || loading || w.busy} value={contextId} onChange={event => setContextId(event.target.value)}><option value="">Select an existing visit</option>{contexts.map(row => <option key={row.id} value={row.id}>{type === 'OPD' ? `${instant(row.startAt)} · ${row.status}` : row.admissionNumber} · {row.id.slice(0, 8)}</option>)}</select></label></div>
    {!allowed && <p>You need {type === 'OPD' ? 'scheduling-read' : 'IPD-read'} permission to choose this context.</p>}{loading && <p role="status">Loading available visits…</p>}{error && <p role="alert">{error}</p>}
    <button type="button" className="primary-action" disabled={!contextId || !w.patient || w.busy || w.loading || w.uncertain} onClick={() => {
      try { const payload = encounterPayload(w.patient, type, contexts.find(row => row.id === contextId)); w.run(() => api.createEncounter(payload), 'Encounter created.', saved => w.navigate(w.link('notes', saved.id))); } catch (error) { setError(error.message); }
    }}>Create clinical encounter</button>
  </section>;
}

export function EncounterActions({ workspace: w, dirty = false }) {
  if (!w.ready || !w.canManage || w.encounter.status !== 'OPEN') return null;
  return <div className="clinical-form-actions">{['complete', 'cancel'].map(action => <button key={action} type="button" className="secondary-action" disabled={dirty || w.busy || w.uncertain} onClick={() => { if (window.confirm(`${action === 'complete' ? 'Complete' : 'Cancel'} this clinical encounter?`)) w.run(() => api.finishEncounter(w.encounterId, action), `Encounter ${action === 'complete' ? 'completed' : 'cancelled'}.`); }}>{action === 'complete' ? 'Complete visit' : 'Cancel visit'}</button>)}{dirty && <p>Save or discard note changes before closing the visit.</p>}</div>;
}
