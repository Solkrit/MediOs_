import { authenticatedRequest } from './authService.js';
const query = values => new URLSearchParams(Object.entries(values).filter(([, value]) => value !== '' && value != null)).toString();
const path = id => `/clinical/encounters/${encodeURIComponent(id)}`;
export const clinicalRecordsService = {
  encounters: patientId => authenticatedRequest(`/clinical/encounters?${query({ patientId })}`),
  encounter: id => authenticatedRequest(path(id)),
  createEncounter: body => authenticatedRequest('/clinical/encounters', { method: 'POST', body }),
  saveSoap: (id, body) => authenticatedRequest(`${path(id)}/soap`, { method: 'PATCH', body }),
  soapVersions: (id, page = 1) => authenticatedRequest(`${path(id)}/soap/versions?${query({ page, limit: 10 })}`),
  finishEncounter: (id, action) => {
    if (!['complete', 'cancel'].includes(action)) throw new Error('Invalid encounter action.');
    return authenticatedRequest(`${path(id)}/${action}`, { method: 'POST' });
  },
  icd10: q => authenticatedRequest(`/clinical/icd10?${query({ q, limit: 20 })}`),
  createDiagnosis: (id, body) => authenticatedRequest(`${path(id)}/diagnoses`, { method: 'POST', body }),
  attachments: id => authenticatedRequest(`${path(id)}/attachments`),
  drugs: () => authenticatedRequest('/clinical/drugs?activeOnly=true'),
  createPrescription: (id, body) => authenticatedRequest(`${path(id)}/prescriptions`, { method: 'POST', body }),
  cancelPrescription: id => authenticatedRequest(`/clinical/prescriptions/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status: 'CANCELLED' } }),
};
