# SwasthOS Frontend

Connected workflow: [Billing and invoice integration](BILLING.md).
Connected workflow: [Clinical records, SOAP revisions and prescriptions](CLINICAL.md).


## Getting started

```
npm install
npm run dev
```

## Vercel routing

Set the Vercel project's Root Directory to `frontend` and Output Directory to
`dist`. The `vercel.json` in this directory serves `index.html` for client-side
routes, so opening or refreshing `/login`, `/staff/scheduling`, or
`/staff/departments/ipd` loads React Router instead of a hosting 404. Existing
static assets are served normally. Authentication and route permissions still
apply after the app loads.

Keep `VITE_API_BASE_URL` set to the Render backend's origin in the Vercel
Production environment. The frontend rewrite does not proxy API requests;
they continue to use that backend URL. Deploy after changing this configuration.

## Login after backend inactivity

Submitting the login form first checks the public backend `/health` endpoint.
The existing paragraph and button show startup progress while the server wakes.
Health requests may retry for up to two minutes, with each attempt limited to
15 seconds and a short pause between attempts. Readiness requires both
`status: "ok"` and `database: "up"`; temporary network failures, startup HTML and
5xx responses do not count as ready.

Credentials are submitted once after readiness. Login POSTs are never
automatically replayed. Startup failure leaves the form available to retry, and
leaving the page cancels the wait. This handles free-instance startup delays;
it does not prevent the hosting provider from putting the server to sleep.
