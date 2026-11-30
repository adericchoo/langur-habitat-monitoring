# Upload the basemap tiles to private R2

This script uploads **only** PNG tiles from `web/public/basemap/` to the
private `langur-private-data` bucket. It keeps object keys aligned with the
website paths, such as `basemap/tiles/8/132/91.png`. It does not upload TIFFs,
GeoJSON, driver footprints, sightings, or policy outputs.

The current local inventory is 5,347 PNG tiles (about 471 MB): 2000 and
2017–2025. One `.aux.xml` sidecar is present and is intentionally not uploaded.
The script resumes safely by overwriting tiles with the same key, reports
failures, then checks R2 object count and total bytes. Credentials are prompted
without echo and are not written to a file or printed.

## 1. Create a narrowly scoped R2 credential

In Cloudflare Dashboard, open **R2 Object Storage → Manage R2 API Tokens** and
create an S3 API token with **Object Read & Write** permission limited to the
`langur-private-data` bucket. Keep the Access Key ID and Secret Access Key
available locally; never paste them into chat or source files. The Account ID
is available in the R2 Overview page.

## 2. Install the uploader dependency and upload

In PowerShell:

```powershell
cd C:\studio
python -m pip install -r backend\deployment\r2_upload_requirements.txt
python backend\deployment\upload_basemaps_to_r2.py
```

The script prompts for the Cloudflare Account ID, Access Key ID, and Secret
Access Key. The key prompts are hidden. It prints progress and a verification
summary. If any tile fails, rerun the same command; already-uploaded keys are
safe to overwrite.

## 3. Verify on the protected staging site

After the script prints `Verified: 5,347 R2 objects`, sign in to the staging
site and open the region map. It requests the current year tiles under
`/basemap/tiles/{z}/{x}/{y}.png`. The Worker requires a valid application
session before it fetches any object from R2. Test a direct tile URL in a
private/incognito browser; it should redirect to Cloudflare Access or return
401 without an authenticated session.

Basemap tile keys already match the frontend URLs and Worker R2 binding. No
public R2 URL or bucket website endpoint is needed.
