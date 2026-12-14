# Sanitized UI Preview — Setup and Handoff

This guide is for someone receiving only the `sanatized` folder. It assumes no
knowledge of the original project.

## What this package is

This is a stand-alone front-end mock-up for a habitat-monitoring dashboard. It
demonstrates the intended screen layout and simple UI interactions:

- Main map-style display with generic illustrative shapes and clickable sample
  markers.
- Region and year selectors, including a split compare-years view.
- Layer menu, workflow navigation, metric cards, and a pinned-finding card.
- Report-preview panel.
- Responsive layout for desktop and smaller screens.

The map illustration is SVG drawn in the UI. It is not a real map and does not
encode real boundaries or coordinates. Every metric, region name, year value,
marker, and finding is demonstration content. It is not analytical output.

## What is deliberately not included

- No species names, survey locations, protected-area boundaries, active-threat
  locations, or client/partner identities.
- No Earth Engine scripts, project IDs, asset IDs, service accounts, credentials,
  or private configuration.
- No TIFF/GeoTIFF/COG rasters, GeoJSON, shapefiles, basemap tiles, or other GIS
  data.
- No backend, authentication, database, report-generation service, or connection
  to live metrics.
- No real PDF export. The report control only opens an illustrative preview.

Do not replace the placeholders with real records in this shareable folder. The
production application should receive reviewed data through a separately secured
backend or approved storage integration.

## Requirements

- Windows 10/11, macOS, or Linux.
- Node.js 20 LTS recommended (Node.js 18 or newer should work with the Vite 6
  toolchain).
- npm, installed with Node.js.
- Internet access only for the first dependency installation (`npm install`).
  The UI itself uses local source files and does not call project services.

No Google account, Earth Engine registration, Google Cloud project, Python,
QGIS, database, environment variables, or API keys are needed.

## Install and run on Windows PowerShell

1. Extract or copy the complete `sanatized` folder to a local path. For the
   current computer, the folder is `C:\studio\sanatized`.
2. Open PowerShell and run:

   ```powershell
   cd C:\studio\sanatized
   node --version
   npm.cmd --version
   npm.cmd install
   npm.cmd run dev
   ```

   Use `npm.cmd` in PowerShell so the instructions work even when the machine's
   execution policy blocks `npm.ps1`.

3. Open the URL printed in the terminal. Vite normally prints
   `http://localhost:5173/`.
4. Keep the terminal open while previewing. Press `Ctrl+C` in that terminal to
   stop the development server.

## Install and run on macOS/Linux

```bash
cd /path/to/sanatized
node --version
npm --version
npm install
npm run dev
```

Open the local URL printed by Vite and use `Ctrl+C` to stop the server.

## Build and preview a production bundle

From `C:\studio\sanatized` in PowerShell:

```powershell
npm.cmd run build
npm.cmd run preview
```

Open the preview URL printed by Vite (normally `http://localhost:4173/`). The
compiled static UI is written to `dist/`. This package has no local map-data
folder, so the build should contain only the UI, bundled dependencies, and static
HTML/CSS/JS. Do not add real project data to `public/` or `dist/`.

## Use the interface

- Change the sample region with the region pill at the top.
- Choose a display year from the right-side selector.
- Turn on the compare switch to show a baseline/current split map and select a
  baseline year.
- Open **Layers** over the map to toggle illustrative overlays.
- Click one of the sample map markers to display a placeholder finding card;
  click it again or use the close control to dismiss it.
- Use the bottom navigation to switch between the demo workflow sections.
- Choose **Open report preview** or the Report section to see the report-preview
  layout. It does not create or download a PDF.

## Folder structure

```text
sanatized/
├── index.html             Vite page shell and generic title
├── package.json           Dependencies and run/build commands
├── package-lock.json      Exact dependency resolution (created by npm install)
├── vite.config.ts         Vite + React configuration
├── tsconfig*.json         TypeScript configuration
├── SETUP_GUIDE.md         This handoff and setup guide
├── MIGRATION_HANDOFF.md    Completed work, blockers, and migration sequence
└── src/
    ├── main.tsx           React entry point
    ├── App.tsx            Generic dashboard layout and demo interactions
    └── style.css          Self-contained responsive styles
```

`node_modules/`, `dist/`, local environment files, and TypeScript build metadata
are ignored by `.gitignore` and should not be shared as source.

## Share this folder safely

This folder sits inside a larger local workspace that contains unrelated private
project files. If sharing through GitHub, create a **separate repository rooted
at this `sanatized` folder**, or copy this folder into a clean repository. Do not
run `git add .` from `C:\studio`; that would include files outside this sanitized
package if they are not ignored.

Before sharing, inspect the file list and confirm it contains only the files
listed above. Never copy any source-project data directories, processing scripts,
rasters, vectors, private configuration, or environment files into this folder.

## Troubleshooting

- **`npm` is blocked in PowerShell:** use `npm.cmd` as shown above; do not change
  the computer's execution policy just for this project.
- **`node` is not recognized:** install Node.js 20 LTS, open a new terminal, and
  retry `node --version`.
- **Port 5173 is in use:** Vite will print a different available port; open that
  URL instead.
- **Dependency installation fails:** check internet access and retry
  `npm.cmd install`. No credentials are needed.
- **A map or metric looks real:** it is still placeholder content. This UI does
  not load external geographic data or calculate actual results.

## Handoff boundary

This is a UI preview only. Connecting it to real maps, analysis, login, report
PDF creation, or client hosting requires a separate implementation and a
security review of the data flow. Keep sensitive input data and outputs outside
this package.
