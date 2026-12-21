import { useEffect, useId, useRef, useState } from 'react';

export function IpdDialog({ title, busy = false, onClose, children }) {
  const ref = useRef(null), titleId = useId();
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="bed-allocation-modal restored-ipd-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="bed-modal-header"><div><span className="modal-label">Bed allocation</span><h2 id={titleId}>{title}</h2></div><button type="button" className="modal-close" aria-label="Close bed dialog" disabled={busy} onClick={onClose}>×</button></div>
    {children}
  </dialog>;
}

export function IpdActionDialog({ title, onClose, onSubmit, children, submitLabel = 'Save', disabled = false }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <IpdDialog title={title} busy={busy} onClose={onClose}>
    {error && <p className="scheduling-error" role="alert">{error}</p>}
    <form onSubmit={async event => {
      event.preventDefault(); if (busy) return; setBusy(true); setError('');
      try { await onSubmit(); onClose(); } catch (error) { setError(error.message || 'Unable to save. Refresh before retrying if the connection was interrupted.'); } finally { setBusy(false); }
    }}><fieldset className="scheduling-fieldset" disabled={busy}>{children}<div className="modal-actions"><button type="button" className="secondary-action" onClick={onClose}>Cancel</button><button className="primary-action" disabled={disabled}>{busy ? 'Saving…' : submitLabel}</button></div></fieldset></form>
  </IpdDialog>;
}
