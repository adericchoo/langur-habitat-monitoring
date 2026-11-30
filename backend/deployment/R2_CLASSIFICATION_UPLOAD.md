# Upload annual classifier maps to private R2

## Current staging status (2026-11-30)

The nine annual classifier COGs were uploaded to the private R2 bucket using
Wrangler's authenticated upload. The production UI exposes the authenticated
classifier layer and year-pair toggle. The script below is retained for future
reruns or replacement rasters.

This uploads only the nine reviewed annual classification COGs:
`landcover_2017.tif` through `landcover_2025.tif` from
`web/public/rasters/`. The map requests these exact object paths through the
authenticated Worker: `/rasters/landcover_YYYY.tif`.

The local files total about 104 MB. The script does not upload all-bands/source
TIFFs, basemaps, precise overlays, sightings, or policy outputs. It prompts for
credentials without echoing them and does not save them to disk. Rerunning is
safe; it overwrites only the same nine object keys and verifies each file size.

## Before uploading

The earlier basemap upload used a restricted R2 S3 API token. If that token was
revoked, create a new token with **Object Read & Write** access limited to the
`langur-private-data` bucket. You need the Cloudflare Account ID, S3 Access Key
ID, and S3 Secret Access Key. Do not paste the keys into chat or source files.

## Upload

In PowerShell:

```powershell
cd C:\studio
python -m pip install -r backend\deployment\r2_upload_requirements.txt
python backend\deployment\upload_classification_rasters_to_r2.py
```

Enter the Account ID, Access Key ID, and Secret Access Key at the hidden
prompts. Wait for `Verified: 9 annual rasters; 104,105,414 bytes.`

## Check the hosted map

Sign in to the protected staging site, open Habitat loss, and choose a year
from 2017 to 2025. The annual class raster is served by the Worker from private
R2 after it checks the application session. Check that the land-cover layer is
visible and that changing years changes the classified map. Direct raster URLs
must return 401 when requested without a signed-in session.

After verification, revoke the temporary R2 API token if it is no longer
needed. Keep the original local TIFFs.
