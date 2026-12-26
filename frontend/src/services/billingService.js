import { authenticatedRequest } from './authService.js';

const invoicePath = id => `/invoices/${encodeURIComponent(id)}`;
const query = filters => new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null)).toString();

export const billingService = {
  list: (filters = {}) => authenticatedRequest(`/invoices?${query(filters)}`),
  get: id => authenticatedRequest(invoicePath(id)),
  create: body => authenticatedRequest('/invoices', { method: 'POST', body }),
  update: (id, body) => authenticatedRequest(invoicePath(id), { method: 'PATCH', body }),
  changeStatus: (id, status) => {
    // Payment collection is a separate workflow, never a local status toggle.
    if (!['ISSUED', 'CANCELLED'].includes(status)) throw new Error('Use the payment workflow to record collections.');
    return authenticatedRequest(`${invoicePath(id)}/status`, { method: 'PATCH', body: { status } });
  },
  payments: id => authenticatedRequest(`${invoicePath(id)}/payments`),
  reconciliation: id => authenticatedRequest(`${invoicePath(id)}/reconciliation`),
};
