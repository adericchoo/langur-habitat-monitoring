# Local authentication API

This first API slice supports the web app's existing `GET /api/session` and
`GET /api/login` routes. Cloudflare Access performs interactive sign-in. The API
validates the Access JWT itself and maps the verified email to `user` or `admin`
using server-side allowlists. It has no application password store.

## Local run on Windows PowerShell

Open a terminal in `C:\studio`:

```powershell
py -3.14 -m venv backend\api\.venv
backend\api\.venv\Scripts\python.exe -m pip install -r backend\api\requirements.txt
Copy-Item backend\api\.env.example backend\api\.env
```

Edit `backend\api\.env` and set the Cloudflare Access team domain, application
audience tag, and approved admin/user email addresses. Do not put credentials or
private asset IDs in this file. `.env` is ignored by Git.

Start the API in terminal 1:

```powershell
Set-Location C:\studio
backend\api\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend\api --env-file backend\api\.env --host 127.0.0.1 --port 8080
```

Start the frontend in terminal 2:

```powershell
Set-Location C:\studio\web
npm.cmd run dev
```

The Vite development server forwards `/api/*` to the local API. The existing
username/password form in Vite development remains a visual demo only and does
not authenticate requests to this API.

## Verify the local API

In another PowerShell window:

```powershell
Invoke-RestMethod http://127.0.0.1:8080/api/healthz
try { Invoke-RestMethod http://127.0.0.1:8080/api/session } catch { $_.ErrorDetails.Message }
```

The health check should return `status: ok`. Without a real Cloudflare Access
JWT, `/api/session` must return HTTP 401. Do not add a development header or
password bypass to make it return a user.

## Cloudflare Access setup required for a successful session

1. Create an Access application for the website/API hostname and allow only the
   intended people to sign in.
2. Choose the identity provider and approved user/admin email lists with the
   project owner. Assign roles through the backend allowlists, not an editable
   browser value.
3. Copy the Access team hostname and application audience tag into the API's
   deployment configuration. They are identifiers, not secret keys.
4. Ensure the API origin remains protected by JWT verification even if a caller
   reaches the Cloud Run URL directly. Keep future API routes behind the same
   identity check and add explicit role checks for each operation.

Do not deploy until the Cloudflare hostname, Access app, audience, and account
allowlists have been reviewed. This API does not yet start Cloud Run jobs, serve
R2 objects, persist sessions/jobs, or generate reports.
