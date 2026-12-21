# Client setup

> **Start here:** Follow [CLIENT_HANDOVER.md](CLIENT_HANDOVER.md) first for the complete non-technical handover. This file is the detailed reference for account and first deployment details.

This repository deploys the web shell as Cloudflare Worker static assets. It does
not require a Pages project. Create a Worker project and an R2 bucket in the
client's Cloudflare account, then configure the bindings in a local copy of
`backend/edge/wrangler.example.jsonc`. Replace every example value with a
client-owned value; do not commit the resulting private config.

## Cloudflare resources

1. Create or select a Cloudflare account and a Worker project (`<YOUR_WORKER_NAME>`).
2. Create a private R2 bucket (`<YOUR_BUCKET>`). Bind it to the Worker using the
   example config's `PRIVATE_FILES` binding. Keep the bucket private; access is
   through the Worker and the configured access gate.
3. The `DB` D1 binding is used for authentication state. If the client enables
   that feature, create a D1 database and apply the tracked migration:

   ```powershell
   npx wrangler d1 migrations apply <YOUR_D1_DATABASE_NAME> --remote --config backend/edge/wrangler.jsonc
   ```

4. Configure the client's Access application and policy for the Worker host.
   Access setup is in the Cloudflare dashboard; the repository does not contain
   client credentials or policies.

## Variables and secrets

Variable and secret names documented by the repository (names only):

- Upload/pipeline: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
  `R2_BUCKET`, `R2_SOURCE_DIR`, `R2_UPLOAD_WORKERS`, `GEE_SERVICE_ACCOUNT_JSON`.
- Worker/API: `FIRST_ADMIN_SETUP_SECRET`, `CF_ACCESS_TEAM_DOMAIN`,
  `CF_ACCESS_AUD`, `ADMIN_EMAILS`, `USER_EMAILS`, `APP_BASE_URL`, `LLM_BASE_URL`.
- Web build: `VITE_TILES_BASE_URL`, `VITE_BASEMAP_TILES`,
  `VITE_BASEMAP_TILES_2000`.

Use `.env.example`, `web/.env.example`, and `backend/api/.env.example` as name
lists. Put secret values in the client's local environment or `wrangler secret`
store; never place them in Git. The basemap uploader reads its R2 settings from
the `R2_*` environment variables. `R2_SOURCE_DIR` may be omitted to use the
repository's `web/public/basemap` folder; relative overrides resolve from the
repository root.

## Local build and first Worker deploy

From a clean clone, install the documented Python requirements for the pipeline
and build the web app:

```powershell
npx wrangler login
npm ci --prefix web
npm run build --prefix web
python backend/deployment/prepare_staging_site.py
```

Copy `backend/edge/wrangler.example.jsonc` to the local
`backend/edge/wrangler.jsonc`; set the client's Worker name, static-assets
directory, R2 binding and optional D1 binding. Confirm that the assets directory
points to the output of the staging script. After data has been transferred as
described in `DATA_TRANSFER.md`, deploy the Worker:

```powershell
npx wrangler deploy --config backend/edge/wrangler.jsonc
```

Check the deployment status with `npx wrangler deployments status` and test the
site through the client's Access gate. Do not copy a config containing client
IDs or resource names into the repository.
