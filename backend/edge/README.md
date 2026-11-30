# Cloudflare Worker authentication and private-file gateway

This directory contains the Worker source, empty D1 schema migration, and a
portable Wrangler configuration template. It contains no account rows or API
credentials.

## What it provides

- Username/password sign-in backed by D1. Passwords are stored as salted
  PBKDF2-SHA256 hashes; sessions use HttpOnly, SameSite cookies.
- Admin-only user management and a one-time first-admin bootstrap protected by
  the `FIRST_ADMIN_SETUP_SECRET` Worker secret.
- Private R2 delivery for `/basemap/*`, `/rasters/*`, `/data/*`, and `/dev/*`.
  During staging, **all R2-backed data routes require an admin session**.
- Security checks for same-origin writes, session expiry, login throttling, and
  role checks on private file requests.

## Configure a deployment

1. Copy `wrangler.example.jsonc` to `wrangler.jsonc`.
2. Replace the D1 database name and ID and the private R2 bucket name with
   resources in the deployment's Cloudflare account. The local
   `wrangler.jsonc` is ignored by Git.
3. Apply `migrations/0001_auth.sql` to the chosen D1 database.
4. Create the first admin through the one-time bootstrap route. Set
   `FIRST_ADMIN_SETUP_SECRET` with Wrangler; never place it in source control.
5. Keep the R2 bucket private and protect the site hostname with the approved
   access policy before inviting users.

## Local development

From the repository root, after creating `wrangler.jsonc` as described above:

```powershell
npx.cmd wrangler d1 migrations apply DB --local --config backend\edge\wrangler.jsonc
npx.cmd wrangler dev --config backend\edge\wrangler.jsonc --local --ip 127.0.0.1 --port 8787
```

The local D1 database starts empty. Do not add real user accounts, passwords,
service-account keys, precise sightings, or generated private geometry to this
repository.
