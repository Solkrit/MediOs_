import { useEffect, useState } from 'react';
import { clinicalRecordsService } from '../../../services/clinicalRecordsService.js';

export default function Icd10Lookup({ value, onChange, disabled = false }) {
  const [query, setQuery] = useState(''), [search, setSearch] = useState(null);
  const [result, setResult] = useState(null), [loading, setLoading] = useState(false), [error, setError] = useState('');
  useEffect(() => { if (value) setQuery(`${value.code} — ${value.description}`); }, [value]);
  useEffect(() => {
    if (!search) { setLoading(false); return; }
    let active = true; setLoading(true); setError(''); setResult(null);
    clinicalRecordsService.icd10(search.q).then(data => { if (!Array.isArray(data?.data)) throw new Error('Invalid ICD-10 response.'); if (active) setResult(data); }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search]);
  const submit = () => { if (query.trim()) setSearch({ q: query.trim() }); };
  return <div className="clinical-form-field clinical-diagnosis-lookup"><label htmlFor="clinical-diagnosis-search">Diagnosis (ICD-10)</label><input id="clinical-diagnosis-search" type="search" disabled={disabled} value={query} onChange={event => { setQuery(event.target.value); setSearch(null); setResult(null); onChange(null); }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); submit(); } }} placeholder="Search by diagnosis or ICD-10 code" autoComplete="off" /><button type="button" className="secondary-action" disabled={disabled || loading || !query.trim()} onClick={submit}>Search ICD-10</button>
    {loading && <p role="status">Searching catalogue…</p>}{error && <p role="alert">{error}</p>}
    {result && <div className="clinical-search-results">{result.data.filter(row => row.isActive).map(row => <button type="button" className="clinical-search-result" disabled={disabled} key={row.code} onClick={() => { onChange(row); setResult(null); }}><strong>{row.code}</strong><span>{row.description}</span></button>)}{!result.data.some(row => row.isActive) && <p>No active matching codes. Refine the search or ask your administrator to check the imported catalogue.</p>}{result.meta.total > result.data.length && <p>First 20 matches shown. Refine your search.</p>}</div>}
    {value && <p className="clinical-selected-value">Selected: {value.code} — {value.description}</p>}<p className="clinical-field-description">Results come from the backend ICD-10 catalogue. Only active codes can be added.</p>
  </div>;
}
