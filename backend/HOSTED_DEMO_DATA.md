# Hosted six-feature meeting demo

Website: https://medi-os-sepia.vercel.app

The local checkpoint seed does not populate Neon. Use the separate hosted
command after the existing DEMO hospital/admin setup and schema migrations.
No DNS or GoDaddy changes are needed.

## Prepare the hosted data

From the repository's `backend` directory, in an interactive local terminal:

```powershell
npm run demo:hosted -- --apply
```

Paste the same **direct Neon connection string used by Render** at the hidden
prompt. Confirm the printed hostname/database. Choose and repeat a private
password for new fictional demo staff accounts. The existing `admin@test.com`
password is never changed. Neither password nor connection string is saved
in this guide, shell arguments, or a committed file.

The default presentation date is today in India. For a meeting on another day,
set `DEMO_SEED_DATE` to that date before running. Each date has its own branch,
record identifiers and presenter accounts. For 22 December 2026 the branch is
**Checkpoint Demo · 2026-12-22**, and the presenter email is
**checkpoint.20261222.presenter@example.test**.

Wait for **Hosted demo data prepared** and check `actual` in the output:

| Feature | Prepared records |
| --- | --- |
| Staff management | 8 staff, including an inactive pharmacist |
| Patient management | 12 fictional profiles with medical history examples |
| Appointment scheduling | 9 appointments over yesterday/today/tomorrow; 2 doctors and 2 rooms |
| Bed management / IPD | 10 beds and 6 admissions; free/occupied/maintenance beds and bed history |
| Emergency | 4 visits at different stages, with 3 assessment examples |
| Staff attendance | 6 saved records, with both presenter clock-ins left unused |

Verify later without adding data:

```powershell
npm run demo:hosted -- --check
```

The command accepts only SSL-enabled direct Neon URLs, requires the existing
DEMO hospital/roles/active plan and enabled IPD/Emergency modules, and does not
modify hospital, role, department or plan configuration. Records are create-only
inside one transaction; every pre-existing row in the fixture's affected models
is checked for changes. A rerun preserves passwords, live edits, cancellations,
transfers, discharges and attendance. It does not reset a rehearsal. On a seed
failure, the transaction rolls back. Do not use `prisma:seed` as a workaround.

No messages, payment requests or notification/billing jobs are created by the
seed. Live actions performed through the application follow its normal workflows.

## Before the meeting

1. Finish the hosted command and confirm the counts before presenting. Local
   seed success alone is not proof that Neon has the data.
2. Open the website a few minutes early and sign in with hospital **DEMO**.
   Render Free can need time to wake; login waits up to two minutes.
3. Use the existing hospital admin for the staff-management screen. Search for
   `checkpoint.20261222` (the date in the demo emails) to avoid unrelated staff.
4. For the other screens, the dated presenter account keeps records scoped to
   that branch. Its password is the demo password chosen in the seed prompt.
5. Each browser tab has its own session. Sign in separately where requested.
6. Keep presenter **Clock in**, pharmacist **Activate**, and the bed transfer
   for the live meeting. Do not consume them during rehearsal.

## Nontechnical demo, about six minutes

Opening: **“SwasthOS brings the front desk, staff and patient-care operations into
one place. I’ll show a fictional hospital day, using saved records and a few
live actions.”**

| Order / screen | What to show and do | What to say |
| --- | --- | --- |
| 1. [Staff](https://medi-os-sepia.vercel.app/staff/settings/staff), 45 seconds | Search **checkpoint.20261222**. Show doctors, nurses and reception. Activate **Checkpoint Pharmacist Asha Nair** if you want one quick live change. Avoid deactivating your own account. | “The hospital manages staff accounts centrally, controls their roles, and can activate or deactivate access when someone joins or leaves.” |
| 2. [Patients](https://medi-os-sepia.vercel.app/staff/patients), 50 seconds | Open **Asha Patel [Demo]** for the recorded allergy, then **Rohan Mehta [Demo]** for his chronic condition. Optionally edit one fictional contact detail and save. | “Reception and care teams can find a patient quickly and keep contact details and important medical information in one record.” |
| 3. [Scheduling](https://medi-os-sepia.vercel.app/staff/scheduling), 60 seconds | Select the presentation date in **Calendar options**. Open **Priya Sen [Demo]** at **14:00** with **Checkpoint Dr Aditi Rao**, choose **Reschedule / edit**, and move it to **14:30–15:00** if still free. Save and show it in the calendar. | “The front desk can book or move appointments against real doctors and rooms. The system checks availability before saving, helping prevent clashes.” |
| 4. [IPD / Beds](https://medi-os-sepia.vercel.app/staff/departments/ipd), 75 seconds | Show compact room-and-bed tiles. **Asha Patel [Demo]** is ready for transfer to an available bed, such as **Private 201 A**. Confirm the transfer and open her history. **Nisha Shah [Demo]** is separately ready for allocation; **Rohan Mehta [Demo]** is ready for discharge. Show one live action, not all three. | “The team can see current bed availability, allocate or transfer a patient, and retain the history of the stay. Discharge releases the bed.” |
| 5. [Emergency](https://medi-os-sepia.vercel.app/staff/departments/emergency), 60 seconds | Show **Leela Kapoor [Demo]** awaiting assessment, **Neel Verma [Demo]** already triaged and **Tara Menon [Demo]** in treatment. Start treatment for Neel and show the saved stage change. Leave Leela's assessment for a second demonstration. | “Emergency staff can record the patient's arrival, assess urgency and follow the visit through treatment to an outcome, so the team can see what needs attention.” |
| 6. [Attendance](https://medi-os-sepia.vercel.app/staff/attendance), 45 seconds | Sign in as the dated presenter. Show saved records, widening the dates to include yesterday for all six examples. **Clock in** live; leave clock-out until the end if desired. | “Staff record their own arrival and departure, while the administrator reviews attendance in one place.” |

Closing: **“These actions are saved, rather than being display-only examples.
The hospital can follow patients, bookings, beds, emergency visits and staff
activity through the same system.”**

## Keep the pitch accurate

- Bed management shows current occupancy and transfers; it is not a future
  bed-reservation calendar. Floors and assigned bed staff are not recorded by
  the current backend. The restored screen does not invent them.
- Appointment times display in IST. Attendance records follow the current UTC-day
  policy; one clock-in/out is allowed per account per attendance day.
- An emergency outcome of Admitted does not automatically create an IPD
  admission. Demonstrate the inpatient workflow separately.
- Do not claim WhatsApp, ABHA, cashless claims, online payments or every other
  visible module is part of this six-feature integration demo.
- Seeded histories are prepared fictional examples. Refresh after a live action
  to demonstrate that the action itself was saved.
