# Data transfer

> **Start here:** Follow [CLIENT_HANDOVER.md](CLIENT_HANDOVER.md) first for the complete non-technical handover. This file is the detailed reference for data-transfer details.

The repository contains application code and example configuration, not the
private runtime package or private Google Earth Engine (GEE) assets. Private
data and GEE assets are **NOT in GitHub** and must be transferred separately and
securely by their owner.

## What is stored where

- **R2:** runtime rasters, basemap tiles, aggregate metric files, and private
  overlays. Common key families are `rasters/landcover_YEAR.tif`,
  `basemap/tiles-YEAR/{z}/{x}/{y}.png`, `data/`, and `dev/`. The Worker routes
  `/rasters/*`, `/basemap/*`, `/data/*`, and `/dev/*` to the private object
  store, subject to the configured access gate.
- **D1:** authentication records used by the Worker when that feature is
  enabled. Schema is in `backend/edge/migrations/`; D1 is not a data-package
  substitute for R2 metrics or rasters.
- **GEE:** owner-controlled assets and source imagery/classification inputs.
  GEE task definitions and example asset configuration are under
  `pipeline/gee/`. Asset IDs, project-specific source data, and service-account
  material are deliberately not included in GitHub.

The current private objects and GEE assets must be inventoried by the data
owner. Generate a `data_manifest.csv` using `data_manifest.template.csv`; record
relative path/key, purpose, whether it is public or private, size, and SHA-256.
Do not include credentials, coordinates, feature records, or secrets in the
manifest.

## Export and transfer process

1. The repository contains GEE handoff documentation and classifier tooling under
   `pipeline/gee/`, but not a complete owner-independent export recipe for every
   private input. The owner must use the authorized Earth Engine workflow and
   asset configuration documented for their project to export the required
   rasters and tables to an owner-held staging location. Then use the matching
   pipeline/conversion scripts in this repository to produce runtime formats.
   GitHub does not provide owner-specific GEE inputs or completed exports.
2. Assemble the R2 runtime package from the owner's existing R2 inventory and
   the generated outputs. Preserve the relative key layout; do not rename
   objects without updating the Worker/app contract.
3. Transfer the private package through an owner-approved encrypted channel.
   The client should receive it directly into a controlled local staging
   directory, not through a public repository or issue tracker.
4. Create a new private R2 bucket in the client's account. Before each upload,
   check whether the destination key already exists. Upload only to the
   client-owned bucket, for example:

   ```powershell
   npx wrangler r2 object put <YOUR_BUCKET>/<KEY> --file=<LOCAL_FILE> --remote
   ```

For basemap tiles, the repository uploader is
`backend/deployment/upload_basemaps_to_r2.py`. It reads
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`
from the environment. `R2_SOURCE_DIR` optionally selects the local source
folder, and `R2_UPLOAD_WORKERS` sets concurrency. It keeps the local relative
tile path under the `basemap/` key prefix. Configure these values locally; do
not put credential values in the manifest or Git.

5. Read each uploaded object back to a temporary file and compare byte size and
   SHA-256 with the owner's manifest. Example PowerShell commands:

   ```powershell
   npx wrangler r2 object get <YOUR_BUCKET>/<KEY> --remote --file <TEMP_FILE>
   (Get-Item <TEMP_FILE>).Length
   Get-FileHash <TEMP_FILE> -Algorithm SHA256
   ```

6. Keep the manifest and verification results with the client's release
   records. Delete temporary read-back copies after verification according to
   the client's data-handling policy.

The owner must provide the data package separately. This handover does not
assert that any existing live-site data has been copied, regenerated, or
verified for a client account.

## Forest metric inputs and provenance

The study-area boundary required by `habitat_loss.py` is private and not tracked in GitHub. The data owner must transfer it securely to the client; the expected filename and placeholder location are documented in `PIPELINE.md`. The current live Forest JSON's exact producing run was not preserved. Regenerate the Forest metric with the transferred boundary, then compare and validate the result before publishing it. The metric script's year-suffixed JSON output must be copied or renamed manually to the runtime `data/forest_loss.json` filename; no repository script performs that step.
