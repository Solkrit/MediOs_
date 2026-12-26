import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import { billingService } from '../../../services/billingService.js';
import { BranchField, PatientPicker, useBranches } from '../../operations/OperationsShared.jsx';
import { personName, instant } from '../../operations/operationsData.js';
import { blankInvoiceItem, invoiceForm, invoicePayload, invoiceStatuses, money, previewTotals } from '../billingData.js';
import '../billing.css';

export default function InvoiceBuilderPage() {
  const { user } = useAuth();
  const canManage = user.permissions.includes('billing:manage');
  const canFindPatient = user.permissions.includes('patients:read');
  const canReadPayments = user.permissions.includes('payments:read');
  const branches = useBranches();
  const [params, setParams] = useSearchParams();
  const invoiceId = params.get('invoiceId') || '';
  const [branchId, setBranchId] = useState(user.branchId || '');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null), [listLoading, setListLoading] = useState(true), [listError, setListError] = useState('');
  const [invoice, setInvoice] = useState(null), [patient, setPatient] = useState(null);
  const [form, setForm] = useState(() => invoiceForm());
  const [detailLoading, setDetailLoading] = useState(false), [detailError, setDetailError] = useState('');
  const [payments, setPayments] = useState([]), [paymentError, setPaymentError] = useState('');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [reconciliation, setReconciliation] = useState(null);
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false);
  const [notice, setNotice] = useState(''), [actionError, setActionError] = useState('');
  const [listRevision, setListRevision] = useState(0), [detailRevision, setDetailRevision] = useState(0);
  const pending = useRef(false);
  const initial = invoice ? invoiceForm(invoice) : null;
  const dirty = !!invoice && JSON.stringify(initial) !== JSON.stringify(form);
  const selectedReady = !invoiceId || invoice?.id === invoiceId;
  const editable = canManage && selectedReady && !detailLoading && !detailError && !busy && (!invoice || invoice.status === 'DRAFT');
  const catalogueLines = !!invoice?.items.some(item => item.billingCatalogueItemId);
  const preview = previewTotals(form.items);
  const totals = invoice && !dirty ? { subtotal: invoice.subtotalAmount, tax: invoice.taxAmount, total: invoice.totalAmount } : preview;

  useEffect(() => {
    let active = true; setListLoading(true); setListError('');
    billingService.list({ branchId, status, page, limit: 20 }).then(result => {
      if (!Array.isArray(result?.data) || !result.meta) throw new Error('Invalid invoice list response.');
      if (active) setList(result);
    }).catch(error => { if (active) setListError(error.message); }).finally(() => { if (active) setListLoading(false); });
    return () => { active = false; };
  }, [branchId, status, page, listRevision]);

  useEffect(() => {
    let active = true;
    setInvoice(null); setPatient(null); setForm(invoiceForm()); setReconciliation(null); setPayments([]);
    setDetailError(''); setPaymentError(''); setPaymentLoading(!!invoiceId && canReadPayments); setActionError(''); setUncertain(false);
    if (!invoiceId) { setDetailLoading(false); return; }
    setDetailLoading(true);
    Promise.all([billingService.get(invoiceId), billingService.reconciliation(invoiceId)]).then(([saved, ledger]) => {
      if (!saved?.id || !Array.isArray(saved.items)) throw new Error('Invalid invoice response.');
      if (active) { setInvoice(saved); setPatient(saved.patient); setForm(invoiceForm(saved)); setReconciliation(ledger); }
    }).catch(error => { if (active) setDetailError(error.message); }).finally(() => { if (active) setDetailLoading(false); });
    if (canReadPayments) billingService.payments(invoiceId).then(result => {
      if (!Array.isArray(result)) throw new Error('Invalid payment history response.');
      if (active) setPayments(result);
    }).catch(error => { if (active) setPaymentError(error.message); }).finally(() => { if (active) setPaymentLoading(false); });
    return () => { active = false; };
  }, [invoiceId, detailRevision, canReadPayments]);

  function navigateTo(id) {
    if (pending.current || detailLoading) return;
    const unsaved = dirty || (!invoice && (patient || form.notes || form.placeOfSupplyStateCode || form.items.some(item => item.description || item.rate || item.hsnSac || item.quantity !== '1' || item.gst !== '0')));
    if (unsaved && !window.confirm('Discard unsaved invoice changes?')) return;
    setNotice(''); setActionError('');
    if (id === invoiceId) setDetailRevision(value => value + 1);
    else setParams(id ? { invoiceId: id } : {});
    // A new, already-empty URL does not rerun the effect.
    if (!id) { setInvoice(null); setPatient(null); setForm(invoiceForm()); setUncertain(false); }
  }

  function updateItem(id, key, value) {
    setForm(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, [key]: value } : item) }));
  }

  async function mutate(operation, message) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setActionError(''); setNotice('');
    try {
      const saved = await operation();
      setInvoice(saved); setPatient(saved.patient); setForm(invoiceForm(saved));
      setNotice(message); setListRevision(value => value + 1);
      if (saved.id !== invoiceId) setParams({ invoiceId: saved.id });
      else setDetailRevision(value => value + 1);
    } catch (error) {
      setActionError(error.message || 'Unable to save invoice.');
      // An interrupted write may have reached the server. Require inspection,
      // rather than offering a blind repeat that could create another invoice.
      if (!error.status || error.status >= 500) setUncertain(true);
    } finally { pending.current = false; setBusy(false); }
  }

  function save() {
    try {
      const body = invoicePayload({ patient, branchId: user.branchId || patient?.branchId || branchId, form, original: invoice });
      if (invoice && !Object.keys(body).length) { setNotice('No draft changes to save.'); return; }
      mutate(() => invoice ? billingService.update(invoice.id, body) : billingService.create(body), invoice ? 'Draft changes saved.' : 'Draft invoice saved.');
    } catch (error) { setActionError(error.message); }
  }

  function changeStatus(next) {
    if (!invoice || dirty || !window.confirm(`${next === 'ISSUED' ? 'Issue' : 'Cancel'} invoice ${invoice.invoiceNumber}?`)) return;
    mutate(() => billingService.changeStatus(invoice.id, next), next === 'ISSUED' ? 'Invoice issued.' : 'Invoice cancelled.');
  }

  return <div className="invoice-builder-page billing-api-screen">
    <div className="page-title-row"><div><h1>Billing &amp; Invoice</h1><p>Create invoices, calculate GST and review recorded collections.</p></div><div className="invoice-status">{invoice?.status || 'New draft'}</div></div>
    {notice && <p role="status">{notice}</p>}{actionError && <p role="alert">{actionError}</p>}
    {uncertain && <p role="alert">The save result could not be confirmed. Refresh the saved invoice list and inspect the latest records before starting another draft or retrying.</p>}

    <section className="invoice-section billing-list-section">
      <div className="invoice-section-header"><h2>Saved invoices</h2><button className="secondary-action" disabled={busy || listLoading} onClick={() => setListRevision(value => value + 1)}>Refresh invoices</button>{canManage && <button className="primary-action" disabled={busy || detailLoading} onClick={() => navigateTo('')}>New invoice</button>}</div>
      <div className="invoice-form-grid"><BranchField branches={branches.branches} value={branchId} onChange={value => { setBranchId(value); setPage(1); }} /><label className="form-field">Invoice status<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{invoiceStatuses.map(value => <option key={value}>{value}</option>)}</select></label></div>
      {branches.error && <p role="alert">{branches.error} <button onClick={branches.retry}>Retry branches</button></p>}
      {listLoading ? <p role="status">Loading invoices…</p> : listError ? <p role="alert">{listError}</p> : !list?.data.length ? <p>No invoices match these filters.</p> : <>
        <div className="invoice-table-wrapper"><table className="invoice-table"><thead><tr><th>Invoice</th><th>Patient</th><th>Status</th><th>Total</th><th>Created (IST)</th><th></th></tr></thead><tbody>{list.data.map(row => <tr key={row.id}><td>{row.invoiceNumber}</td><td>{personName(row.patient)}</td><td>{row.status}</td><td>{money(row.totalAmount)}</td><td>{instant(row.createdAt)}</td><td><button className="secondary-action" disabled={busy || detailLoading} onClick={() => navigateTo(row.id)}>Open</button></td></tr>)}</tbody></table></div>
        <div className="billing-actions"><button disabled={page <= 1 || listLoading} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page} of {list.meta.totalPages || 1} · {list.meta.total} invoices</span><button disabled={page >= list.meta.totalPages || listLoading} onClick={() => setPage(value => value + 1)}>Next</button></div>
      </>}
    </section>

    {detailLoading ? <p role="status">Loading saved invoice…</p> : detailError ? <section role="alert" className="invoice-section"><p>{detailError}</p><button onClick={() => setDetailRevision(value => value + 1)}>Retry invoice</button></section> : <>
      <section className="invoice-section"><div className="invoice-section-header"><div><span className="section-label">PATIENT</span><h2>Patient Details</h2></div>{invoice && <strong>{invoice.invoiceNumber}</strong>}</div>
        {!invoice && canManage && canFindPatient && <PatientPicker selected={patient} disabled={busy} onSelect={selected => setPatient(selected)} />}
        {!invoice && !canFindPatient && <p>Patient search permission is required to create an invoice.</p>}
        <div className="invoice-form-grid"><div className="form-field"><label>Patient Name</label><input readOnly value={patient ? personName(patient) : ''} placeholder="Select a registered patient" /></div><div className="form-field"><label>Patient ID</label><input readOnly value={patient?.id || ''} /></div></div>
        {!invoice && patient?.branchId && <p>The invoice will use the selected patient’s branch.</p>}
      </section>

      <section className="invoice-section"><div className="invoice-section-header"><div><span className="section-label">CHARGES</span><h2>Invoice Items</h2></div>{editable && !catalogueLines && <button className="primary-action" onClick={() => setForm(current => ({ ...current, items: [...current.items, blankInvoiceItem()] }))}>+ Add Item</button>}</div>
        {catalogueLines && <p>Saved catalogue line prices are preserved. This editor supports notes changes for this invoice.</p>}
        <fieldset disabled={!editable || catalogueLines} className="billing-fieldset"><div className="invoice-table-wrapper"><table className="invoice-table"><thead><tr><th>Description</th><th>HSN/SAC</th><th>Qty</th><th>Rate</th><th>GST %</th><th>Amount before GST</th><th></th></tr></thead><tbody>{form.items.map((item, index) => <tr key={item.id}>
          <td><input aria-label={`Item ${index + 1} description`} value={item.description} onChange={event => updateItem(item.id, 'description', event.target.value)} placeholder="Service / item" /></td>
          <td><input aria-label={`Item ${index + 1} HSN/SAC`} value={item.hsnSac} onChange={event => updateItem(item.id, 'hsnSac', event.target.value)} placeholder="Required for GST" /></td>
          {[['quantity', 'Qty', '1', '1'], ['rate', 'Rate', '0', '0.01'], ['gst', 'GST', '0', '0.01']].map(([key, title, min, step]) => <td key={key}><input aria-label={`Item ${index + 1} ${title}`} className="small-input" type="number" min={min} step={step} max={key === 'gst' ? '100' : undefined} value={item[key]} onChange={event => updateItem(item.id, key, event.target.value)} /></td>)}
          <td><strong>{money(Number(item.quantity) * Number(item.rate))}</strong></td><td>{editable && !catalogueLines && <button aria-label={`Remove item ${index + 1}`} className="remove-item" disabled={form.items.length === 1} onClick={() => setForm(current => ({ ...current, items: current.items.filter(row => row.id !== item.id) }))}>×</button>}</td>
        </tr>)}</tbody></table></div></fieldset>
        <div className="invoice-form-grid"><label className="form-field">Place of supply (state code)<input value={form.placeOfSupplyStateCode} disabled={!editable || catalogueLines} onChange={event => setForm(current => ({ ...current, placeOfSupplyStateCode: event.target.value }))} placeholder="Two-digit GST state code" /></label><label className="form-field">Invoice notes<textarea value={form.notes} disabled={!editable} onChange={event => setForm(current => ({ ...current, notes: event.target.value }))} /></label></div>
        {!invoice && <p>Taxed invoices require the hospital’s GSTIN and supplier state to be configured. The server validates these details.</p>}
      </section>

      <div className="invoice-bottom-grid"><section className="invoice-section"><div className="invoice-section-header"><div><span className="section-label">PAYMENT</span><h2>Recorded Collections</h2></div></div>
        {invoice?.status === 'CANCELLED' && <p>This invoice is cancelled. Amounts are shown for history, not as a request for payment.</p>}
        {!invoice ? <p>Save an invoice to review its collections.</p> : <>
          {reconciliation && <dl><dt>Successful payments</dt><dd>{money(reconciliation.successfulPayments)}</dd><dt>Successful refunds</dt><dd>{money(reconciliation.successfulRefunds)}</dd><dt>Net collected</dt><dd>{money(reconciliation.netCollected)}</dd><dt>Outstanding before refunds</dt><dd>{money(reconciliation.outstanding)}</dd></dl>}
          {canReadPayments ? paymentLoading ? <p role="status">Loading payment history…</p> : paymentError ? <p role="alert">{paymentError}</p> : payments.length ? <ul>{payments.map(payment => <li key={payment.id}>{money(payment.amount)} · {payment.status} · {payment.provider}{payment.payerType ? ` · ${payment.payerType}` : ''}</li>)}</ul> : <p>No payment records found.</p> : <p>Payment history requires payment-read permission.</p>}
        </>}
        <p>Payment collection and payer allocation are not available from this screen. Issuing an invoice does not record a payment.</p>
      </section><section className="invoice-total-card"><p>{invoice && !dirty ? 'Saved totals' : 'Indicative preview — final totals are calculated when saved'}</p>
        <div><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></div><div><span>GST</span><strong>{money(totals.tax)}</strong></div>
        {invoice && !dirty && <>{[['CGST', invoice.cgstAmount], ['SGST', invoice.sgstAmount], ['IGST', invoice.igstAmount]].map(([name, value]) => <div key={name}><span>{name}</span><strong>{money(value)}</strong></div>)}{invoice.supplierGstin && <p>Supplier GSTIN: {invoice.supplierGstin}</p>}</>}
        <div className="invoice-grand-total"><span>Invoice Total</span><strong>{money(totals.total)}</strong></div>
        {editable && <button className="pay-button" disabled={uncertain || (!invoice && (!patient || !canFindPatient))} onClick={save}>{busy ? 'Saving…' : invoice ? 'Save Draft' : 'Create Draft Invoice'}</button>}
        {canManage && invoice && ['DRAFT', 'ISSUED'].includes(invoice.status) && <div className="billing-actions">{invoice.status === 'DRAFT' && <button className="primary-action" disabled={busy || dirty || uncertain} onClick={() => changeStatus('ISSUED')}>Issue invoice</button>}<button className="secondary-action" disabled={busy || dirty || uncertain} onClick={() => changeStatus('CANCELLED')}>Cancel invoice</button></div>}
        {dirty && <p>Save or discard draft changes before changing its status or printing.</p>}
        {invoice && <button className="secondary-action billing-refresh-detail" disabled={busy} onClick={() => navigateTo(invoice.id)}>Reload saved invoice</button>}
      </section></div>
      <div className="invoice-footer"><div><strong>{invoice?.invoiceNumber || 'Invoice Preview'}</strong><span>{patient ? personName(patient) : 'No patient selected'}{invoice ? ` · ${invoice.status}` : ''}</span></div><button className="secondary-action" disabled={!invoice || dirty || busy} onClick={() => window.print()}>Print Invoice</button></div>
    </>}
  </div>;
}
