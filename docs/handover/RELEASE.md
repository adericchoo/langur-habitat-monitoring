# Release procedure

> **Start here:** Follow [CLIENT_HANDOVER.md](CLIENT_HANDOVER.md) first for the complete non-technical handover. This file is the detailed reference for release details.

## Build and audit

```powershell
npm ci --prefix web
npm run typecheck --prefix web
npm test --prefix web
npm run build --prefix web
python backend/deployment/prepare_staging_site.py
```

Audit the prepared staging directory before upload: verify that the compiled
asset paths referenced by `index.html` exist, count and hash every staged file,
and confirm no data, raster, GeoJSON, local config, or credential files are
bundled. Save a SHA-256 manifest outside the public asset tree. Compare that
manifest with the prior approved staging manifest; explain every difference.

## Upload and deploy

1. Upload only reviewed new data objects to the client's private R2 bucket, if
   the release includes data. Never overwrite an existing key without a
   separate verified backup and explicit release decision.
2. Verify each uploaded object's size and SHA-256 by read-back.
3. Upload the compiled Worker assets as a version and record its version ID:

   ```powershell
   npx wrangler versions upload --config backend/edge/wrangler.jsonc --assets <STAGING_DIRECTORY> --message "<RELEASE_MESSAGE>"
   ```

4. If the account supports version traffic splitting, begin with a small
   percentage and verify the build and data paths before moving to 100%:

   ```powershell
   npx wrangler versions deploy <NEW_VERSION_ID>@10% <PREVIOUS_VERSION_ID>@90% --config backend/edge/wrangler.jsonc
   npx wrangler deployments status
   ```

5. Verify the hosted site, Worker version, asset manifest, access behavior, and
   any changed data reads. Record time, version, manifests, data hashes, and
   check results in the client's release log.

## Rollback

Keep the previous version available until the release is accepted. To return
traffic to the recorded version:

```powershell
npx wrangler versions deploy <PREVIOUS_VERSION_ID>@100% --config backend/edge/wrangler.jsonc
npx wrangler deployments status
```

If the release changed data objects, restore only from the client's verified
backup and only under the client's rollback procedure. Do not delete prior R2
objects as part of rollback.
