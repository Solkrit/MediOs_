import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../context/AuthContext.jsx";
import { schedulingService } from "../../../services/schedulingService.js";
import { staffService } from "../../../services/staffService.js";
import { calendarWindow, dateKey, dateLabel, navigateDate } from "../schedulingData.js";
import CalendarView from "../components/CalendarView.jsx";
import AppointmentEditor from "../components/AppointmentEditor.jsx";
import AppointmentDetails from "../components/AppointmentDetails.jsx";
import ResourceEditor from "../components/ResourceEditor.jsx";
import "../scheduling.css";
import "../restoredCalendar.css";

export default function CalendarPage() {
  const { user } = useAuth();
  const canManage = user.permissions.includes("scheduling:manage");
  const canReadPatients = user.permissions.includes("patients:read");
  const canReadBranches = user.permissions.includes("branches:read");
  const [date, setDate] = useState(dateKey());
  const [view, setView] = useState("day");
  const [status, setStatus] = useState("");
  const [branchId, setBranchId] = useState(user.branchId || "");
  const [resourceId, setResourceId] = useState("" );
  const [doctorId, setDoctorId] = useState("" );
  const [appointments, setAppointments] = useState([]);
  const [resources, setResources] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(true);
  const [error, setError] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [revision, setRevision] = useState(0);
  const [lookupRevision, setLookupRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [resourceEditor, setResourceEditor] = useState(false);
  const window = useMemo(() => calendarWindow(date, view), [date, view]);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    schedulingService.appointments({ startAt: window.startAt, endAt: window.endAt, status, branchId }).then(data => {
      if (!active) return;
      if (!Array.isArray(data)) throw new Error("Invalid appointment list response.");
      setAppointments(data);
    }).catch(error => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [window, status, branchId, revision]);
  useEffect(() => {
    let active = true;
    setLookupLoading(true); setLookupError("");
    Promise.allSettled([schedulingService.resources(), canReadBranches ? staffService.branches() : Promise.resolve([])]).then(([resourceResult, branchResult]) => {
      if (!active) return;
      const resourcesOk = resourceResult.status === "fulfilled" && Array.isArray(resourceResult.value);
      const branchesOk = branchResult.status === "fulfilled" && Array.isArray(branchResult.value);
      setResources(resourcesOk ? resourceResult.value : []); setBranches(branchesOk ? branchResult.value : []);
      if (!resourcesOk || !branchesOk) setLookupError("Resource or branch options could not be loaded. Retry options before booking.");
      setLookupLoading(false);
    });
    return () => { active = false; };
  }, [lookupRevision, canReadBranches]);
  const visible = appointments.filter(appointment => (!resourceId || appointment.resources.some(link => link.resourceId === resourceId)) && (!doctorId || appointment.resources.some(link => link.resourceId === doctorId)));
  const saved = (appointment, message = "Appointment saved.") => {
    setNotice(message); setDate(dateKey(appointment.startAt)); setStatus(""); setResourceId(""); setDoctorId(""); setBranchId(user.branchId || appointment.branchId || ""); setRevision(value => value + 1);
  };
  return <div className="scheduling-page restored-scheduling">
    <div className="page-title-row"><div><h1>Scheduling</h1><p>Manage appointments, doctors, rooms and scheduling conflicts.</p></div>
      {canManage && <button type="button" className="primary-action" disabled={!canReadPatients || lookupLoading || !!lookupError || !resources.some(resource => resource.status === 'ACTIVE')} onClick={() => setEditor({ appointment: null })}>+ New Appointment</button>}
    </div>
    {notice && <p role="status" className="scheduling-notice">{notice}</p>}
    {canManage && !canReadPatients && <p className="scheduling-note">Booking requires permission to search patient records. Existing appointments can still be managed.</p>}
    {lookupError && <p className="scheduling-error" role="alert">{lookupError} <button className="secondary-action" disabled={lookupLoading} onClick={() => setLookupRevision(value => value + 1)}>Retry options</button></p>}
    {!lookupLoading && !lookupError && !resources.length && <p className="scheduling-note">No scheduling resources exist yet.{canManage ? ' Add a doctor or room using Calendar options.' : ' Ask an administrator to configure resources.'}</p>}
    <section className="schedule-toolbar">
      <div className="schedule-filters"><div className="schedule-filter"><label htmlFor="calendar-doctor">Doctor</label><select id="calendar-doctor" value={doctorId} onChange={event => setDoctorId(event.target.value)}><option value="">All</option>{resources.filter(resource => resource.type === 'DOCTOR').map(resource => <option value={resource.id} key={resource.id}>{resource.name}{resource.status !== 'ACTIVE' ? ' (inactive)' : ''}</option>)}</select></div>
        <div className="schedule-filter"><label htmlFor="calendar-department">Department</label><select id="calendar-department" disabled title="Departments are not recorded on scheduling resources by the current API"><option>Not recorded</option></select></div>
      </div>
      <div className="calendar-view-switcher">{['day', 'week', 'month'].map(option => <button type="button" key={option} aria-pressed={view === option} className={view === option ? 'selected' : ''} onClick={() => setView(option)}>{option.charAt(0).toUpperCase() + option.slice(1)}</button>)}</div>
    </section>
    <details className="restored-calendar-options"><summary>Calendar options · India Standard Time</summary><div className="schedule-toolbar"><div className="schedule-filters">
      <div className="schedule-filter"><label htmlFor="calendar-date">Calendar date</label><input id="calendar-date" type="date" value={date} onChange={event => { if (event.target.value) setDate(event.target.value); }} /></div>
      <div className="schedule-filter"><label htmlFor="calendar-status">Appointment status</label><select id="calendar-status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></div>
      <div className="schedule-filter"><label htmlFor="calendar-resource">Resource</label><select id="calendar-resource" value={resourceId} onChange={event => setResourceId(event.target.value)}><option value="">All resources</option>{resources.map(resource => <option value={resource.id} key={resource.id}>{resource.name}</option>)}</select></div>
      {!user.branchId && canReadBranches && <div className="schedule-filter"><label htmlFor="calendar-branch">Branch</label><select id="calendar-branch" value={branchId} onChange={event => setBranchId(event.target.value)}><option value="">All permitted branches</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div>}
    </div><div className="scheduling-buttons"><button className="secondary-action" onClick={() => setDate(dateKey())}>Today</button><button className="secondary-action" disabled={loading} onClick={() => { setRevision(value => value + 1); setLookupRevision(value => value + 1); }}>Refresh calendar</button>{canManage && <button className="secondary-action" disabled={lookupLoading || !!lookupError} onClick={() => setResourceEditor(true)}>Add resource</button>}</div></div></details>
    <div aria-busy={loading}>{loading ? <p className="scheduling-state" role="status">Loading appointments...</p> : error ? <div className="scheduling-state" role="alert"><p>{error}</p><button className="secondary-action" onClick={() => setRevision(value => value + 1)}>Retry calendar</button></div> : <CalendarView view={view} date={date} days={window.days} appointments={visible} onSelect={setSelectedId} onNavigate={direction => setDate(previous => navigateDate(previous, view, direction))} />}</div>
    {editor && <AppointmentEditor {...editor} date={date} defaultBranchId={branchId} resources={resources} branches={branches} onSaved={saved} onClose={() => setEditor(null)} />}
    {selectedId && <AppointmentDetails id={selectedId} onClose={() => setSelectedId(null)} onSaved={saved} onEdit={appointment => { setSelectedId(null); setEditor({ appointment }); }} />}
    {resourceEditor && <ResourceEditor branches={branches} onClose={() => setResourceEditor(false)} onSaved={() => { setLookupRevision(value => value + 1); setNotice('Scheduling resource created.'); }} />}
  </div>;
}