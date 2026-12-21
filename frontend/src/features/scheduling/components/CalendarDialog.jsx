import { useEffect, useId, useRef } from 'react';

// Calendar-only presentation; shared workforce and operations dialogs are intact.
export default function CalendarDialog({ title, busy, onClose, children }) {
  const ref = useRef(null), titleId = useId();
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="appointment-modal restored-calendar-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="appointment-modal-header"><div><h2 id={titleId}>{title}</h2><p>Manage the patient's appointment details.</p></div>
      <button className="appointment-modal-close" aria-label="Close appointment dialog" disabled={busy} onClick={onClose}>×</button></div>
    {children}
  </dialog>;
}
