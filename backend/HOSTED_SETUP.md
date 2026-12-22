# First hosted demo hospital and administrator

Use this once the Render API `/health` response reports `database: "up"`.
The Render start command must already have applied the database migrations.
This command creates the agreed demo tenant; it is not a general hospital
onboarding or password-reset command.

From the repository's `backend` folder in an interactive local terminal:

```powershell
npm run setup:hosted -- --apply
```

1. In Neon, open **Connect** for the same branch, database and role used by
   Render. Turn **Connection pooling off** and copy the connection string.
2. Paste it at the terminal's hidden connection-string prompt and press Enter.
   Copy the URL starting with `postgresql://`, without a `psql` command or quotes.
   No characters or asterisks are displayed while entering secrets.
3. Check the printed hostname and database against the Neon target used by
   Render. If they differ, press Ctrl+C before entering a password.
4. Choose a private admin password of at least 12 characters (at most 72 UTF-8
   bytes) and repeat it when prompted. Store it in your password manager.
5. Wait for `Setup complete` and check `created: true`, `adminReady: true`, and
   `demoFeaturesReady: true`.

The setup creates:

- Hospital **SwasthOS Demo Hospital**, code **DEMO**. Existing tenants keep their
  stored hospital name, including **MediOS Demo Hospital**; setup never renames them.
- **Main Branch**, code **MAIN**.
- Default staff roles from the existing role templates and canonical permissions.
- Active hospital-wide **ADMIN** account **admin@test.com**, with the password
  chosen at the prompt. Only its bcrypt password hash is saved in the database.
- A **GROWTH** plan assignment, including scheduling, attendance, IPD and emergency.
  This is an internal feature configuration, not a payment or paid-service purchase.
- A `HOSTED_DEMO_INITIALIZED` audit entry, without the password or database URL.

The command does not create patients, appointments, beds or other demo cases.
It does not copy local records to Neon, load the local `.env`, or change Render
or Vercel settings. No new dependencies are needed if the existing backend
development dependencies are installed. The local database remains separate.

For a read-only status check:

```powershell
npm run setup:hosted -- --check
```

Both commands request the Neon URL privately in the terminal. They accept only
direct Neon PostgreSQL URLs with SSL required. Never paste the URL or password
into chat, a screenshot, or a committed file.

Creation runs inside one database transaction. Existing shared permissions and
plans are preserved; an incompatible existing Growth plan causes a rollback.
Concurrent setup commands serialize using a transaction lock. A successful
rerun reports `created: false` and preserves the existing password, user status,
roles and subscription. An incomplete existing DEMO tenant causes the command
to stop rather than silently repair, promote or reactivate an existing account.
Do not use `prisma:seed` or the local checkpoint seed as a workaround.

After setup, open the deployed frontend and sign in with **DEMO**,
**admin@test.com**, and the password you chose. The frontend must have been rebuilt
with `VITE_API_BASE_URL` set to the Render origin, and Render's `CORS_ORIGINS`
must include the frontend's exact origin. A successful database setup alone
does not verify frontend connectivity or deployed login.

If setup fails, send only the short error message (for example `P1001` means
the database could not be reached; `P2021` can indicate missing migrations).
Do not send your connection string. A failure rolls back changes made by that
setup transaction; it does not reset or recreate the database.
