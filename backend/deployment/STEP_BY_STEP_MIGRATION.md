# Website migration plan (staging deployed; client handover pending)

Updated 2026-11-30. The protected staging Worker and UI are deployed in the
current Cloudflare account (Worker version `7a728fb5-cab0-454f-890d-e193381d2cd2`).
The local UI build and 101-object runtime upload are complete. All R2-backed
website data routes now require an admin session. No project changes were pushed
to GitHub.

## Where each part goes

| Part | Destination | Current status |
| --- | --- | --- |
| React website | Cloudflare Worker static assets | Deployed at `https://langur-habitat-private.valerielimliting.workers.dev`; Cloudflare Access is enabled |
| Basemap tiles | Private Cloudflare R2 bucket | 5,347 PNG tiles uploaded and verified (2000, 2017–2025) |
| Annual classifier rasters | Private Cloudflare R2 bucket | Nine COGs (2017–2025) uploaded; production UI exposes the authenticated layer and compare toggle |
| Aggregated loss and fragmentation metrics | Private Cloudflare R2 bucket | 11 JSON files uploaded under `data/`; authenticated requests enforced |
| Account and session records | Cloudflare D1 | Application login is active; first admin account exists |
| Yearly Earth Engine classification | Existing Google Cloud Run job | 2025 job ran; annual automation and website control are not connected |
| Policy and risk pair outputs | Private Cloudflare R2 bucket / server-side job | All 36 saved policy and 36 risk pair outputs uploaded; server-side recalculation not configured |
| Remaining runtime overlays | Private Cloudflare R2 bucket | 101 allowlisted runtime objects verified (307,408,464 bytes); all R2-backed data routes are admin-only during staging |

R2 stores files; it is not an account database or a server that runs the website. The login page alone does not protect the files. Access must be checked on every file and API request.

## Step 1 — Finish login and access checks before uploading restricted data

- Recommended first staging option: Cloudflare Access with the approved email allowlist. It performs interactive sign-in; the existing `backend/api/main.py` verifies Access JWTs and assigns `user` or `admin`. **No account database is needed for this option.**
- Application username/password code is now prepared in `backend/edge/`: D1 account/session tables, a Worker login gateway, and guarded R2 routes. The account table remains empty. See `backend/edge/README.md` for local checks and the remaining deployment steps. The previous demo passwords no longer sign in.
- Collect the list of approved people, their roles, account recovery process, and who may administer access. Do not create accounts until that list is approved.

## Step 2 — Prepare the deployable website

1. From `C:\studio\web`, run `npm.cmd run build`.
2. From `C:\studio`, run `python backend\deployment\prepare_staging_site.py`.
3. Review `C:\studio\backend\deployment\staging-site`. It contains only the compiled site shell. **Do not upload `C:\studio\web\dist` directly**: the staging helper applies an explicit allowlist even if the Vite build configuration changes later.
4. The Worker checks the admin role before returning any R2-backed website data (`/basemap`, `/rasters`, `/data`, and `/dev`).

## Step 3 — Prepare private R2 data

1. Decide with Save Vietnam's Wildlife which derived images, geometry, metrics, and report fields may be shown to each role. Keep raw partner records and precise sightings out of the browser package.
2. Create a private R2 bucket with **no public bucket URL**. Do not enable public `r2.dev` access or publish unrestricted object URLs.
3. Use `upload_remaining_runtime_to_r2.py` for the reviewed runtime allowlist from `web/public/data` and `web/public/dev`. It uses multipart upload and verifies key sizes. It excludes raw partner records, source rasters, unused CSVs, and legacy files.
4. Upload the approved objects and verify year-by-year object counts, sizes, and checksums against the manifest. Keep the original local copy until verification is complete.
5. Serve R2 objects only through an authenticated Worker/API route. It must check the user session and role *before* retrieving an object. Return 401/403 for unauthorised requests; do not fall back to public static assets.

### Basemap-only staging upload

`upload_basemaps_to_r2.py` uploads only PNGs from `web/public/basemap/`, keeps
the existing `/basemap/...` URL layout, and checks the final object count and
total bytes. It prompts for the R2 S3 token without echoing the secret and does
not write credentials to disk. Read `backend/deployment/R2_BASEMAP_UPLOAD.md`
before running it.

### Annual classifier rasters

The hosted map requests `/rasters/landcover_YYYY.tif` through the authenticated
Worker. Upload only the nine checked annual classification COGs using
`backend/deployment/R2_CLASSIFICATION_UPLOAD.md`; do not upload the all-bands
source TIFFs or other local raster files.

## Step 4 — Connect login, website, and data

1. Deploy the account/auth API and its persistent storage, or configure Cloudflare Access if using email sign-in.
2. Protect the website hostname and all `/api`, `/data`, `/dev`, `/rasters`, and `/basemap` routes. A protected page with public file URLs is not sufficient.
3. The frontend uses authenticated data routes. During staging, only admins can fetch website data; regular users can sign in but the R2-backed map and data requests return 403.
4. Test a logged-out browser, a `user`, and an `admin`. Check that direct file URLs fail when logged out, and that the appropriate years, metrics, map layers, and report exports work when signed in.

## Step 5 — Connect the computation pipeline

1. Keep the existing 2017–2025 calculated outputs as the first reviewed snapshot. They do not need to be recomputed for each website visit.
2. Package the local fragmentation, hotspot, risk summary, and policy scripts as server-side jobs with versioned inputs and outputs. Do not put service-account keys in R2 or the frontend.
3. Connect an authenticated admin-only API to start a yearly job and report job status. The existing 2025 Cloud Run classifier job is not controlled by the website yet.
4. For 2026 onward: run classification and basemap generation, then fragmentation and all required year-pair policy/risk results, review them, and publish the approved new version to R2. A failed run must leave the prior published version available.

## Step 6 — Release checks

- Reconcile the new hotspot count (242 rows) with the earlier 183-row snapshot before claiming comparable trends.
- Confirm geographic and ecological accuracy of the 2017–2025 layers, corridor routes, policy recommendations, and report wording with the project team. Structural checks have passed; independent field validation has not.
- Test access to direct R2 paths, API endpoints, map tiles, rasters, and PDF exports while logged out.
- Record storage and compute costs, billing alerts, backup and restore steps, and the client handover owner.

## Next action

Choose **Cloudflare Access email sign-in** or **application username/password accounts**. This choice determines whether a separate account database is needed. Until that is chosen and implemented, continue locally and do not deploy restricted data.
