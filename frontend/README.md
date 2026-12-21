# MediOS Frontend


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
