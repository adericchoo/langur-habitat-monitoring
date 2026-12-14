# AIForGood Website Migration

**Purpose:** Move the current habitat-monitoring website from the developer's Cloudflare account and local computer into resources owned by the client. This document describes the current working system and the steps needed to reproduce it. It does not include credentials or restricted data.

**Current status (30 November 2026):** The staging website is deployed. Its Cloudflare Worker serves the React site and API, Cloudflare D1 stores login records, and private Cloudflare R2 serves maps and prepared analysis outputs. The 2025 Google Cloud Run classifier job exists separately. The website cannot start or monitor that job yet.

## 1. Understand the parts

| Part | Technology | What it does |
| --- | --- | --- |
| Website | React, MapLibre GL JS, Vite build | Region/year controls, maps, findings, report preview |
| Website backend | Cloudflare Workers, Worker Static Assets | Serves the site, checks sessions and roles, returns private files |
| Accounts | Cloudflare D1 | Stores usernames, password hashes, roles, and sessions |
| Private files | Cloudflare R2 | Stores basemap tiles, annual class rasters, and prepared JSON/GeoJSON outputs |
| PDF | Browser print/save as PDF | Exports the report currently shown in the browser |
| Satellite classification | Google Earth Engine; 2025 Google Cloud Run Job | Produces classification assets separately from the website |
| Other calculations | Local Python pipeline | Produces annual metrics, fragmentation, risk summaries, and policy briefs before upload |

The website selects stored outputs when a visitor changes years. It does not run Earth Engine, the policy pipeline, or the Cloud Run job on each click.

## 2. Decide ownership and obtain access

The client should control its own Cloudflare account and billing, and eventually its own Google Cloud/Earth Engine project. Nominate:

- A client owner for Cloudflare, D1, R2, and Worker deployments.
- A client administrator who can create and disable website accounts.
- A data owner who approves which geospatial outputs each role may see.
- A technical operator for future annual data refreshes and backups.

The current developer account is a staging environment. Plan a fresh client deployment and copy only approved data into it. Do not hand over a personal Cloudflare login or a shared admin password.

## 3. What is transferred

### Source code through GitHub

Clone the reviewed source branch:

~~~powershell
git clone --branch public-ui-backend --single-branch https://github.com/adericchoo/langur-habitat-monitoring.git C:\aiforgood-habitat
~~~

The public branch contains frontend, Cloudflare Worker, schema, and deployment scripts. It does **not** contain the runtime map files or credentials. The branch has not yet been merged into main; use the named branch until the team reviews and merges it.

### Approved runtime package through a private channel

The project owner supplies a versioned, approved package that recreates these paths under C:\aiforgood-habitat\web\public\:

- basemap\tiles-2000, basemap\tiles-2017 through tiles-2024, and basemap\tiles for 2025.
- rasters\landcover_2017.tif through landcover_2025.tif.
- data\annual_compare.json, forest_loss.json, habitat_loss.json, fragmentation_2017.json through fragmentation_2025.json, and drivers\drivers_2017.geojson through drivers_2025.geojson.
- dev\study_areas.geojson, annual habitat_patches and habitat_corridors GeoJSON for 2017–2025, and policy-briefs and risk-summary JSON for the 36 ordered year pairs.

The current staging inventory records **5,347 basemap tiles, nine annual class rasters, and 101 additional runtime objects**. Confirm the package's file list, byte sizes, generation date, class legend, and approval status before transfer. Raw partner sighting records, precise observations, intermediate hotspot tables, all-bands source rasters, credentials, and service-account keys are not needed by the website.

The project owner must approve the recipient and transfer method for derived geometry as well as raw records. Keep the package out of GitHub, email attachments, and public links.

## 4. Prepare the client Cloudflare account

Install Node.js (20 LTS or newer), Python, and Git. Open PowerShell in the cloned project:

~~~powershell
cd C:\aiforgood-habitat
npx.cmd wrangler login
npx.cmd wrangler d1 create aiforgood-habitat-auth
npx.cmd wrangler r2 bucket create aiforgood-habitat-private
~~~

The client records the D1 database name and ID and R2 bucket name in its private deployment notes. Keep the R2 bucket private; do not enable a public bucket domain or r2.dev URL. Configure the client's account billing, budget alert, administrative access, and recovery methods.

## 5. Prepare the website shell

~~~powershell
cd C:\aiforgood-habitat\web
npm.cmd install
npm.cmd run build
cd C:\aiforgood-habitat
python backend\deployment\prepare_staging_site.py
~~~

Deploy only backend\deployment\staging-site as the Worker's static assets. The preparation script copies the compiled HTML/JS/CSS/fonts and excludes the private web\public data. Do not upload web\dist as a general static-site directory.

## 6. Configure D1, R2, and the Worker

Copy the template:

~~~powershell
cd C:\aiforgood-habitat\backend\edge
Copy-Item wrangler.example.jsonc wrangler.jsonc
notepad wrangler.jsonc
~~~

Set the Worker name chosen by the client, the new D1 database_name and database_id, and the new private R2 bucket_name. Keep the binding names **DB** and **PRIVATE_FILES** and the existing assets configuration. The local wrangler.jsonc is Git-ignored; do not commit it.

Apply the schema to the **client's remote D1** after checking that the selected Cloudflare account is the client's:

~~~powershell
cd C:\aiforgood-habitat
npx.cmd wrangler d1 migrations apply aiforgood-habitat-auth --remote --config backend\edge\wrangler.jsonc
~~~

Deploy the Worker:

~~~powershell
npx.cmd wrangler deploy --config backend\edge\wrangler.jsonc
~~~

Generate a unique, random first-admin setup secret locally. Store it using Wrangler's interactive secret prompt; do not paste the value into code, GitHub, chat, or this document:

~~~powershell
npx.cmd wrangler secret put FIRST_ADMIN_SETUP_SECRET --config backend\edge\wrangler.jsonc
~~~

Record the new workers.dev address returned by Wrangler. A custom domain can be added later; it is not required for this staging migration.

The first administrator must be created once using POST /api/setup/first-admin with the setup secret, a new username, display name, and a unique password of at least 12 characters. Have the client administrator complete that bootstrap on the new Worker. Then sign in through the website and create individually named user accounts from **Manage users**. Never reuse or transfer the developer's existing account rows or password hashes.

## 7. Upload approved data to the client's private R2

The three uploader scripts currently contain the staging bucket name as a BUCKET constant. Before running them in the client's checkout, change that constant in **each** script to the client's new private bucket name, and review their file allowlists:

- backend\deployment\upload_basemaps_to_r2.py
- backend\deployment\upload_classification_rasters_to_r2.py
- backend\deployment\upload_remaining_runtime_to_r2.py

Install the uploader dependency:

~~~powershell
cd C:\aiforgood-habitat
python -m pip install -r backend\deployment\r2_upload_requirements.txt
~~~

Create an R2 S3 API token scoped to the new bucket with only the access needed for this upload. The scripts prompt for the account ID, S3 access key ID, and S3 secret access key without saving them. These are distinct from a general Cloudflare API token. Run the scripts after the approved files are in web\public:

~~~powershell
python backend\deployment\upload_basemaps_to_r2.py
python backend\deployment\upload_classification_rasters_to_r2.py
python backend\deployment\upload_remaining_runtime_to_r2.py
~~~

The remaining-runtime uploader covers 101 files; it does **not** include the 11 legacy/annual JSON files listed below. Upload these separately using Wrangler from the checked Cloudflare account (replace the bucket name if the client chose a different one):

~~~powershell
cd C:\aiforgood-habitat
$bucket = 'aiforgood-habitat-private'
$names = @('forest_loss.json', 'habitat_loss.json') + (2017..2025 | ForEach-Object { "fragmentation_$_.json" })
foreach ($name in $names) {
  $file = Join-Path 'web\public\data' $name
  if (-not (Test-Path $file)) { throw "Missing $file" }
  npx.cmd wrangler r2 object put "$bucket/data/$name" "--file=$file" --content-type application/json --remote --config backend\edge\wrangler.jsonc
  if ($LASTEXITCODE -ne 0) { throw "Upload failed: $name" }
}
~~~

The three uploaders check their own object counts and sizes. Record the final totals, including these 11 JSON files. Confirm that representative object keys have the expected prefixes: basemap/, rasters/, data/, and dev/. Do not expose the bucket publicly. Revoke or rotate the temporary upload token after the handover procedure is complete.

## 8. Protect access and check the site

Enable the client's approved Cloudflare Access policy for the Worker hostname, if that is part of the client's access design. The application also requires its own D1 username/password session. The Worker independently checks every private file request.

**Current staging behaviour:** all R2-backed paths require an **admin** session. A regular user can sign in but receives 403 for maps and result files. Before client users are invited, decide which approved data each role may see and implement/test that policy. Do not make everyone an admin merely to make maps appear.

Check the new deployment in three separate browser sessions:

1. **Logged out:** The sign-in page appears. Direct /basemap, /rasters, /data, and /dev requests fail.
2. **Regular user:** Sign-in succeeds. Private files remain blocked under the current staging policy.
3. **Admin:** Basemaps and annual classifiers load for 2017–2025; compare years change both maps; region-specific drivers, patches, and corridors display; fragmentation, risk, and policy panels load their matching year/pair outputs; report preview and browser PDF export work.

The report is a screening product. Review source labels, methods, limitations, dates, credits, and withheld locations before client publication.

## 9. Review calculations before sign-off

Local generation and structural checks cover nine fragmentation snapshots and 36 policy/risk year pairs. They do not amount to independent ecological or legal validation.

Before relying on the figures:

- Reconcile the new 2017–2025 hotspot run's **242 scored rows** with the earlier snapshot's **183 rows**. Check input versions, class mapping, and scoring configuration.
- Confirm annual class maps and the six-class legend against source imagery and independently held-out reference data.
- Review fragmentation/route methods and year-to-year comparability.
- Have Save Vietnam's Wildlife and the relevant legal reviewer review policy matches and report wording.
- Describe the habitat-risk value as a **priority score/proxy**, not a calibrated probability. Show classifier confidence separately from accuracy.

See the local calculation status document for formulas and validation limits. Do not copy private intermediate hotspot or DL record files into the public site.

## 10. Transfer the analysis jobs separately

The existing **Google Cloud Run Job gee-classifier-2025** ran the 2025 Google Earth Engine classification. It is currently separate from the Cloudflare website. The website cannot trigger it, display job status, or automatically publish a new year.

For client ownership of future runs:

1. Set up a client-owned Google Cloud project, billing, Earth Engine registration, and a dedicated least-privilege service account.
2. Give that service account access to each required source asset and a client-owned output asset location. Verify asset reads and output writes from the Cloud Run identity.
3. Build and deploy the classifier job in the client's project. Record the code revision, container image, asset IDs, parameters, and export task IDs.
4. Reproduce one year, compare its output with the accepted baseline, and only then plan 2026 onward.
5. Build the missing orchestration: authenticated admin job start, status, failure handling, basemap production, annual metrics, all new year pairs, review, and publication to R2. A failed update must not replace the accepted files.

Until that orchestration is built, new-year calculations and uploads remain an operator workflow.

## 11. Handover and completion record

Migration of the **existing website** is complete when the client owner can sign in, the approved maps and reports work from the client's Worker/D1/R2, the access checks above pass, and the client holds the deployment and recovery instructions.

Record in a private handover document:

- Client Cloudflare account owner, Worker URL/name, D1 database name/ID, R2 bucket name, and Access policy owner.
- Source branch/commit, deployed Worker version, data package version/checksums, report method version, and upload totals.
- Administrator and user onboarding/recovery process; backup and restore process for D1 and approved R2 objects.
- Billing alerts, expected storage/compute use, operational contact, and review schedule.
- Known validation limits and the outstanding automated annual update work.

Keep the developer's staging environment until the client signs off. Maintain a backup of the accepted client data and the prior Worker deployment so a bad deployment can be rolled back. Do not delete either environment or transfer personal credentials as part of cutover.

