# Connected invoice workflow

The existing `/staff/billing` screen now uses the hospital API instead of local
payment status. The original invoice sections, table, colours and totals card
remain in use. Other hospital screen designs were not changed.

## Available actions

- List saved invoices with branch/status filters and server pagination.
- Open a saved invoice; its `invoiceId` URL parameter survives refresh.
- Select a registered patient and create a draft with manually entered charges.
- Save draft changes, issue the invoice or cancel a draft/issued invoice.
- View the server's saved subtotal, CGST/SGST/IGST and invoice total.
- Read recorded payment history and invoice reconciliation, subject to permission.
- Open the browser print dialog for an unchanged saved invoice. Print styles are
  scoped to billing; paper/PDF output has not been manually verified.

New drafts have no invented patient IDs, consultation prices, tax classifications
or insurance contributions. Taxed lines require an HSN/SAC value and place of
supply. The backend validates the hospital's GST configuration and calculates the
saved totals. Unsaved previews are indicative only.

Notes-only edits omit invoice items so saved catalogue prices are not refreshed.
Invoices containing catalogue lines permit notes changes but not replacement of
those lines in this editor. Status changes require saved draft changes first.

## API and access

| Action | API | Permission |
| --- | --- | --- |
| List/open invoices | `GET /invoices`, `GET /invoices/:id` | `billing:read` |
| Create/edit draft | `POST /invoices`, `PATCH /invoices/:id` | `billing:manage` |
| Issue/cancel | `PATCH /invoices/:id/status` | `billing:manage` |
| Recorded payments | `GET /invoices/:id/payments` | `payments:read` |
| Reconciliation | `GET /invoices/:id/reconciliation` | `billing:read` |

Patient selection requires `patients:read`. The existing `BILLING` plan feature
gate, staff JWT/session checks and hospital/branch guards remain authoritative.
The screen does not expose `PAID` as a manual status action. A status change does
not mean money was collected.

Invoice draft updates condition their database write on draft status and the
original hospital/branch. Status changes condition on the previously read status
and scope. Concurrent status/scope changes return a conflict instead of allowing
the stale write. This does not provide version-based conflict detection for two
edits that both leave an invoice in draft status.

## Boundaries

- No new migration, database reset or production seeding is required.
- Existing Render/Neon configuration and payment-disable flags were not changed.
- Cash/manual payment recording, checkout, refunds, payer allocation and catalogue
  administration are not implemented by this screen. Payment history is read-only.
- Hospital GST settings must already be configured for taxed invoices; the UI
  surfaces backend validation errors rather than inventing those settings.
- An uncertain network write is not automatically repeated. Refresh and inspect
  saved invoices before attempting another create operation.
- Clinical records, pharmacy, diagnostics and other mock modules still need their
  own integrations. This work does not claim all backend integration is complete.

## Verification

- Frontend: 66 tests passed and the production build passed.
- Backend: 31 targeted billing, GST, catalogue and permission tests passed against
  the isolated local `medios_test` database; the backend build passed.
- Real local HTTP: login, create/read/edit, issue/cancel, post-issue edit rejection,
  empty payment history and outstanding balance verified using fictional records.
- Local browser: login, patient selection, draft create/edit, refresh persistence,
  issue/cancel and console-error inspection verified. The temporary QA account was
  disabled and its sessions revoked afterward.
- Production rollout and the separate Northflank migration are not verified here.
