# Migration Handoff — Sanitized UI Preview

**Status date:** 2026-11-29  
**Copy location:** `C:\studio\sanatized`  
**Scope:** This handoff covers only the generic UI preview in this folder. It is
not a handoff of the separate private monitoring system.

## What this package is

This is a clean, standalone UI mock-up made to share the dashboard design without
sharing project-specific records or geospatial data. It was authored as a
separate generic application; it is not a direct sanitized copy of the original
data-connected web app.

The app currently demonstrates:

- A dashboard shell with a map-style panel and right-side analysis panel.
- Generic region and year controls, with a compare-years toggle and split view.
- A layer menu and illustrative overlay controls.
- Clickable sample markers that open a placeholder finding card.
- Navigation between overview, habitat loss, fragmentation, risk, policy, and
  report-preview screens.
- A report-preview layout and responsive styling.

The map is an abstract SVG made from generic shapes. All labels, dates, figures,
and findings are placeholders. The numbers are not calculated and the map is not
georeferenced.

## Work completed here

1. Created a standalone React + TypeScript + Vite app in this folder.
2. Reused the broad dashboard interaction pattern while writing neutral generic
   content and an abstract, non-geographic map illustration.
3. Added local year/region/compare controls, layer menu, pins, placeholder cards,
   navigation, and report preview interactions.
4. Added `README.md`, `SETUP_GUIDE.md`, and this migration handoff.
5. Added ignore rules for dependencies, compiled output, environment files, and
   TypeScript/Vite build artifacts.
6. Installed dependencies locally and built successfully with
   `npm.cmd run build`. Build output was approximately 160 KB JavaScript and
   8 KB CSS before compression. No tests were written or run.
7. Marked generated `dist/`, installed `node_modules/`, TypeScript build info,
   and generated Vite config output as local-only/ignored. The cleanup control
   blocked their deletion in this session, so `dist/` and `node_modules/` may
   still be present locally; remove them manually if a source-only archive is
   required. The lockfile and source remain so another person can reinstall and
   rebuild.

Nothing was committed, pushed, or uploaded.

## Data and security boundary

This folder intentionally has no live project data or project-specific identity.
It contains no real region boundaries, observation points, active-threat areas,
satellite imagery, classification rasters, vector datasets, service credentials,
or private asset references. There is no data directory or `public/` asset
directory in this package.

Keep it that way when sharing. Do not copy real records, study boundaries, map
exports, local config, or generated project outputs into this folder. Treat any
future request to connect real data as a separate security and architecture task.

## Migration issues and current blockers

This UI preview is **not ready to replace or host the live application**. These
parts have not been migrated or implemented here:

- **Real data:** no production API contract, data loader, secure object storage,
  raster/vector delivery, or dataset versioning.
- **Processing:** no remote compute job, scheduler, yearly data refresh, or
  processing-status/error workflow.
- **Calculations:** all displayed figures are placeholders; no validated metric
  calculation is connected.
- **Authentication and roles:** there is no sign-in, user/admin role model,
  session management, or authorization enforcement.
- **Persistence:** pins and selectors live only in browser component state; there
  is no database or saved workspace.
- **Reports:** the report screen is visual only. There is no PDF generation,
  screenshot capture, report storage, or download implementation in this copy.
- **Hosting:** no production hosting, custom domain, CI/CD, monitoring, backup,
  access policy, or client handover configuration.
- **Legal and data review:** no client-approved data permissions, retention
  policy, privacy review, source attribution, or final disclaimer text has been
  connected to this mock-up.

## Suggested migration sequence

1. **Approve the UI shell.** Review screen names, controls, responsive layout,
   and which interactions should remain before connecting any data.
2. **Define a backend interface.** Agree on request/response schemas for the
   selected region, year, map assets, metrics, findings, pin state, and report
   request. Include data version, source, date, units, and validation status.
3. **Choose protected storage and delivery.** Decide where large map assets live,
   which are public or restricted, how URLs are authorized, and how versions are
   promoted. Never put credentials in browser code.
4. **Implement identity and authorization server-side.** Define user/admin roles,
   session expiry, account recovery, audit events, and access rules before
   exposing sensitive data.
5. **Connect one reviewed data slice first.** Implement one year and one approved
   region end-to-end, then verify the displayed map, units, metrics, provenance,
   and empty/error states.
6. **Add report generation.** Generate reports on a trusted server from the same
   versioned calculation results used by the UI; include methods, sources,
   limitations, and review status.
7. **Automate annual updates only after validation.** Add a job, monitoring,
   retry/reporting, and human review gate. A new year must not silently publish
   incomplete or unvalidated outputs.
8. **Prepare production deployment.** Set up separate development/staging and
   production environments, secrets, least-privilege service identities,
   logging, backups, retention, and restore procedures.
9. **Security and content review.** Scan source, built output, maps, reports,
   logs, and CI artifacts for restricted locations and credentials before each
   release.

## Setup and commands

Use `SETUP_GUIDE.md` for full installation instructions. From PowerShell:

```powershell
cd C:\studio\sanatized
npm.cmd install
npm.cmd run dev
```

To build and preview:

```powershell
npm.cmd run build
npm.cmd run preview
```

## Share this folder

This folder is nested inside a larger workspace. Do not create a commit from the
workspace root or run `git add .` in `C:\studio`. To publish this generic preview,
copy only this folder into a clean, separate repository and inspect its file list
and built output before pushing.

## Important handoff note

The original data-connected application and all associated private processing,
data, and deployment work remain outside this sanitized copy. This package does
not include enough information to continue those private tasks. Use the original
restricted project workspace for that work, and do not paste sensitive records
or identifiers into this shareable folder.
