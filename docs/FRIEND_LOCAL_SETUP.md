# Friend setup guide — full local preview

This guide explains how to run the current Langur Habitat Monitor locally from the public GitHub source branch and, if the owner has approved a separate data handoff, load the same map layers used on the owner's computer.

> **Important:** GitHub contains the application source, not the private runtime maps or analytical outputs. A code-only clone will not display the same maps. Get the approved runtime-data package from the project owner through a private, access-controlled transfer. Do not look for those files in GitHub.

## What you need

- Windows 10/11
- Git
- Node.js 20 LTS or newer, with npm
- Python 3.10+ (only needed to prepare the Worker static shell)
- Cloudflare Wrangler, installed on demand by npx
- The approved runtime-data package from the project owner if you need the actual map layers
- A local admin account created by the setup steps below

The local setup uses Wrangler's **local** D1 and R2 emulators. It does not require the owner's Cloudflare login, D1 database, R2 credentials, or production account. Do not add --remote to these Wrangler commands.

## 1. Clone the source branch

Open PowerShell:

~~~powershell
cd C:\
git clone --branch public-ui-backend --single-branch https://github.com/adericchoo/langur-habitat-monitoring.git langur-habitat-monitoring
cd C:\langur-habitat-monitoring
~~~

This checks out the public-ui-backend source branch. It contains the website and backend source; large map/runtime data is excluded.

## 2. Install and build the website

~~~powershell
cd C:\langur-habitat-monitoring\web
npm.cmd install
npm.cmd run build
~~~

npm.cmd avoids PowerShell's npm.ps1 execution-policy error.

Prepare the static shell used by the local Worker:

~~~powershell
cd C:\langur-habitat-monitoring
python backend\deployment\prepare_staging_site.py
~~~

The prepared shell includes the compiled HTML, JavaScript, CSS, and fonts only.

## 3. Configure a local-only Worker

Create a local Wrangler config from the checked-in example:

~~~powershell
cd C:\langur-habitat-monitoring\backend\edge
Copy-Item wrangler.example.jsonc wrangler.jsonc
notepad wrangler.jsonc
~~~

In wrangler.jsonc, use local-only identifiers:

- D1 database_name: langur-local-auth
- D1 database_id: 00000000-0000-0000-0000-000000000001
- R2 bucket_name: langur-local-runtime

Keep the binding names DB and PRIVATE_FILES. Do not put real Cloudflare credentials or the owner's production resource IDs in this file. Do not deploy this local config.

Before making a local secret file, add it to this clone's private Git exclude list:

~~~powershell
cd C:\langur-habitat-monitoring
Add-Content .git\info\exclude 'backend/edge/.dev.vars'
~~~

Generate a one-time local bootstrap secret and save it in the ignored file:

~~~powershell
cd C:\langur-habitat-monitoring\backend\edge
$bytes = New-Object byte[] 48
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$setupSecret = [Convert]::ToBase64String($bytes)
Set-Content -Encoding ascii -NoNewline .dev.vars "FIRST_ADMIN_SETUP_SECRET=$setupSecret"
Remove-Variable setupSecret, bytes, rng
~~~

Apply the local D1 schema:

~~~powershell
npx.cmd wrangler d1 migrations apply langur-local-auth --local --config wrangler.jsonc
~~~

## 4. Get the approved runtime data

Ask the project owner for the current **approved local runtime-data package**. The owner should confirm which layers are approved for you to view. Do not request or redistribute raw langur sighting/record files, survey coordinates, service-account files, or passwords.

The expected package recreates these paths under C:\langur-habitat-monitoring\web\public\:

~~~text
basemap\
  tiles-2000\
  tiles-2017\ ... tiles-2024\
  tiles\                         (2025)
rasters\
  landcover_2017.tif ... landcover_2025.tif
data\
  annual_compare.json
  forest_loss.json
  habitat_loss.json
  fragmentation_2017.json ... fragmentation_2025.json
  drivers\
    drivers_2017.geojson ... drivers_2025.geojson
dev\
  study_areas.geojson
  habitat_patches_2017.geojson ... habitat_patches_2025.geojson
  habitat_corridors_2017.geojson ... habitat_corridors_2025.geojson
  policy-briefs-<baseline>-<current>.json
  risk-summary-<baseline>-<current>.json
~~~

The pair-specific policy/risk files cover the supported year pairs. The local source code does not generate or download these outputs automatically.

Extract/copy only the approved package so those paths exist. Keep all source files inside the repository's ignored web\public directory. Do not put private data in GitHub or commit it.

## 5. Load the files into the local R2 emulator

Wrangler's local R2 bucket starts empty. From the Worker folder, run this PowerShell block. It uploads files from the four runtime directories to the **local emulator** using --local; it does not upload them to Cloudflare.

~~~powershell
cd C:\langur-habitat-monitoring\backend\edge
$repo = (Resolve-Path ..\..).Path
$public = Join-Path $repo 'web\public'
$bucket = 'langur-local-runtime'
$folders = @('basemap', 'rasters', 'data', 'dev')
$files = foreach ($folder in $folders) {
  $path = Join-Path $public $folder
  if (-not (Test-Path $path)) { throw "Missing runtime folder: $path" }
  Get-ChildItem -LiteralPath $path -File -Recurse
}
foreach ($file in $files) {
  $key = $file.FullName.Substring($public.Length + 1).Replace('\', '/')
  Write-Host "Loading $key"
  npx.cmd wrangler r2 object put "$bucket/$key" "--file=$($file.FullName)" --local --config wrangler.jsonc
  if ($LASTEXITCODE -ne 0) { throw "R2 local upload failed for $key" }
}
Write-Host "Loaded $($files.Count) local objects."
~~~

This may take several minutes because the basemap contains thousands of small image tiles. The local R2 state persists under Wrangler's local state directory. Keep the same Worker folder/config when you restart the Worker.

## 6. Start the local Worker

Leave this PowerShell window running:

~~~powershell
cd C:\langur-habitat-monitoring\backend\edge
npx.cmd wrangler dev --config wrangler.jsonc --local --ip 127.0.0.1 --port 8787
~~~

This Worker serves the built website and its authenticated local R2 routes from the same origin. Do not close the Worker terminal while using the website.

## 7. Create a local administrator

Open a **second** PowerShell window and run:

~~~powershell
cd C:\langur-habitat-monitoring\backend\edge
$setupSecret = (Get-Content .dev.vars | Where-Object { $_ -like 'FIRST_ADMIN_SETUP_SECRET=*' }) -replace '^FIRST_ADMIN_SETUP_SECRET=', ''
$securePassword = Read-Host 'Choose a local admin password (12+ characters)' -AsSecureString
$password = [System.Net.NetworkCredential]::new('', $securePassword).Password
$payload = @{ username = 'admin'; name = 'Local Administrator'; password = $password; setupSecret = $setupSecret } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8787/api/setup/first-admin' -Headers @{ Origin = 'http://127.0.0.1:8787' } -ContentType 'application/json' -Body $payload
Remove-Variable setupSecret, securePassword, password, payload
~~~

The local admin is stored only in this computer's local D1 database. Pick a unique local password; do not reuse the live-site password. This bootstrap works once per local D1 database. If you already started Wrangler, leave that Worker running while you do this step.

## 8. Open the website

Open http://127.0.0.1:8787/ in your browser. Sign in with the local username/password created above. Use this same-origin Worker URL so the local login and private-data checks work correctly.

## 9. What should appear

With the approved runtime files loaded, the local app should provide:

- Basemap year selection for 2000 and 2017–2025 (2025 uses the tiles directory).
- Annual six-class land-cover rasters for 2017–2025.
- Compare maps using the selected baseline/current years.
- Year-specific driver pins and callouts for the selected region.
- Annual patch and corridor overlays.
- Available annual comparison, fragmentation, policy, and risk-summary outputs.
- The report preview and PDF export controls.

Results are screening outputs. The interface does not make them independently validated observations. A pair with no corresponding output should remain unavailable; do not copy another pair's figures into it.

## Troubleshooting

- **/api/session returns 401:** Sign in through the page after creating the local admin. A 401 before login is expected.
- **The page does not open:** Confirm the Worker is running on 127.0.0.1:8787 and that the build and staging preparation steps completed.
- **A map area is blank or returns 404:** Confirm the approved data package was extracted to web\public, then repeat the local R2 upload block. Local R2 does not copy files from R2 or GitHub by itself.
- **A private data URL returns 403:** Sign in with the local admin. The Worker restricts map/runtime data routes to admins in this staging configuration.
- **A year/pair says data is unavailable:** The matching file is absent; the UI intentionally does not substitute a different year or comparison pair.
- **The app shows the UI but no maps:** The source clone alone is not a full data package. Obtain the approved runtime package separately.
- **PowerShell says npm scripts are disabled:** Use npm.cmd for npm commands.
- **Never run wrangler deploy from this local guide.** The commands above are for local preview only.

## Data and access boundary

The GitHub branch is source code. The private runtime package and any local accounts are separate. Transfer runtime layers only to people approved by the data owner; do not send raw langur records, precise sightings, passwords, Cloudflare API tokens, or service-account keys. This guide does not grant access to the hosted Worker, its D1 database, or its R2 bucket.

The local code and output data are not guaranteed to be byte-for-byte identical to the owner's current checkout. Confirm the package version/date with the owner before comparing figures.
