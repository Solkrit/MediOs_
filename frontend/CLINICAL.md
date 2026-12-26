# Connected clinical records

Routes:

- `/staff/clinical-records`: patient selection and saved encounter overview.
- `/staff/clinical-records/notes`: SOAP notes, revisions and diagnoses.
- `/staff/clinical-records/prescriptions`: saved prescriptions and safety findings.

The existing clinical page/cards/form styles are retained. Shared scoped styles
support connected selectors and feedback; unrelated screens were not redesigned.

## Working flow

1. Find a registered patient. Visits are fetched for that patient only; the UI
   does not load all hospital clinical records on initial entry.
2. Select a saved encounter, or start an OPD encounter from an existing scheduled
   or completed appointment, or an IPD encounter from an active admission.
3. The backend records the signed-in account as provider. The UI does not invent
   provider assignments, patient IDs or visit IDs.
4. Save a SOAP note. Changed sections are sent to the backend; revision history
   is paginated and retains prior content. Notes can be amended after completion
   under existing backend rules. Cancelled encounters are read-only.
5. Search the backend ICD-10 catalogue, select an active result and save it as a
   primary/secondary diagnosis. Diagnosis and SOAP saves are separate actions.
6. Add clinician-entered medicines or select an active hospital drug entry. Save
   the prescription through the existing backend safety evaluation. No dose,
   frequency or duration is supplied automatically.
7. Review saved prescriptions, recorded findings and interaction-provider status.
   Cancel an active prescription when authorized. No safety override UI is added.

`patientId` and `encounterId` URL parameters retain context across refresh and
between clinical screens. Patient browsing requires `patients:read`; existing
encounter links can be read using clinical permission without patient search.
Creation requires scheduling/IPD read permission for the selected context.
All changes require `clinical:manage` and the existing `CLINICAL` feature gate.
Backend hospital and branch authorization remains authoritative.

## Backend safeguards

- Context-free encounters inherit the creator/patient branch, preserving access.
- SOAP and prescription creation recheck cancellation/scope inside the locked
  encounter transaction, preventing writes based on an earlier stale read.
- Completing/cancelling a visit conditions the write on its prior status/scope.
- Staff encounter/prescription reads include saved safety findings. Existing
  patient-portal response fields are not expanded with those staff details.
- Safety-block errors expose their summaries in the form. The UI does not retry
  a blocked prescription or automatically supply override permissions/reasons.

## Important boundaries

- No schema migration, production seed or Razorpay configuration change is needed.
- Diagnosis results depend on the imported backend catalogue. The existing small
  development fixture is not a complete authoritative ICD-10 dataset. No dataset
  was imported into Neon during this work.
- The drug catalogue may be empty. Manual medicines may remain unresolved.
- The interaction adapter remains unavailable. The UI explicitly reports checks
  as incomplete; saved prescriptions do not imply verified drug interactions.
- Attachment metadata can be viewed. Upload/download controls are not integrated;
  the previous filenames-only control is no longer used by these screens. Hosted
  clinical storage still requires a separately validated persistence setup.
- Existing emergency encounters can be opened, but this UI creates OPD/IPD visits
  only; emergency intake remains in the Emergency workflow.
- Diagnosis editing/deletion, prescribing on behalf of a selected doctor,
  prescription printing, formulary administration and pharmacy dispensing remain
  separate work. Creating an encounter does not advance appointment/IPD status.
- The legacy in-memory ClinicalNotesStore is no longer consumed by the connected
  pages. Old transient browser notes are not automatically uploaded.

## Verification

- 71 frontend tests passed; frontend and backend production builds passed.
- 101 clinical backend tests passed, including isolated PostgreSQL tenant scope,
  ICD-10 validation, SOAP versions, attachments, safety evaluation and outbox logic.
- Local HTTP verification confirmed encounter creation, SOAP save/reload/version
  history, persisted diagnoses, prescription persistence and safety availability.
- Local browser verification exercised saved note editing/refresh, ICD-10 lookup
  and diagnosis creation, prescription create/refresh/cancel, visit context
  selection/creation/completion/cancellation, and cancelled-note read-only state.
- Only fictional local records were used. QA prescriptions were cancelled, the
  temporary QA account disabled and its sessions revoked after verification.
- Production rollout and the Northflank migration have not been verified here.
