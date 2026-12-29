# Nivas Living and NivasDesk

## Run locally (Node 20+)
Windows PowerShell:

    $env:ADMIN_EMAIL="you@example.com"; $env:ADMIN_PASSWORD="choose-a-12-character-password"; npm.cmd start

Mac or Linux:

    ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=choose-a-12-character-password npm start

Website: http://localhost:3000   ERP: http://localhost:3000/erp/

Local mode stores data in `data/db.json`; keep that file backed up.

## Deploy to Vercel

If Vercel connects to the parent folder, set its Root Directory to `nivas-server` (the folder
containing `package.json` and `vercel.json`).

1. Create a Neon Postgres database from the Vercel Marketplace and connect it to this project.
2. In Vercel Project Settings → Environment Variables, set `ADMIN_EMAIL` and `ADMIN_PASSWORD`
   (at least 12 characters). Neon should add `DATABASE_URL`; if not, add the pooled Neon
   connection string as `DATABASE_URL`.
3. Set `TRUST_PROXY` to `1`, then redeploy. Vercel serves `public/` and routes `/api/*`
   to the Node.js function in `api/index.js`; application data, sessions, and rate limits
   are stored in Postgres rather than serverless-instance memory or disk.
4. To keep existing local data, run this once in PowerShell before switching users to Vercel:

       $env:DATABASE_URL="your-Neon-connection-string"; npm.cmd run migrate:data

   The migration refuses to overwrite existing application state. It reads `data/db.json`
   (or the file named by `DATA_FILE`) and can be rerun to add enquiries not already present.

Set Vercel's Node.js version to 20 or newer. Do not set a custom Build Command; set the Output
Directory to `public` (also configured in `vercel.json`). Never commit database URLs or admin
credentials. GitHub Pages cannot run the API.

## Accounts and password recovery

The first owner account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Sign in as the
owner and open **Governance → User accounts** to create accounts; public registration is
disabled. Choose a role and property for staff, or link a Resident account to an active
resident record. Account roles and property scope are enforced by the API.
Owners can also set passwords for active accounts from the account list. Passwords must be
12–128 characters; changing one signs out that account's existing sessions.

The public login page also offers one-click role demos backed only by synthetic sample data,
including 12 sample residents, 10 employees, and workflows for each role. Demo changes are
saved in a separate browser-local store; older demo saves are upgraded with new sample records.
They do not create a server session or modify live property data. Each role sees only its
relevant sections and assigned demo property. Real users should use the email/password form.

Forgot-password links require `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in Vercel. Set
`APP_URL` to the production URL. `onboarding@resend.dev` is for testing only and Resend
limits its recipients to verified addresses; verify a domain before enabling general
password recovery. Reset links expire after 15 minutes and can only be used once.

## Limits
Local mode keeps a `.bak` copy of the previous JSON save. Vercel mode stores app data and
accounts in the connected Postgres database. Do not store ID documents.
