# Habitat Monitoring UI Preview

A self-contained, generic front-end preview of a habitat monitoring dashboard.
All map shapes, markers, names, years, and figures in the preview are illustrative
placeholders. This folder contains no project dataset or live service connection.

## Start here

Read [SETUP_GUIDE.md](SETUP_GUIDE.md) for install and run steps. Read
[MIGRATION_HANDOFF.md](MIGRATION_HANDOFF.md) for completed work, migration gaps,
and a safe next-step sequence. Then run the app from this folder:

```powershell
cd C:\studio\sanatized
npm.cmd install
npm.cmd run dev
```

Open the local address printed by Vite, normally `http://localhost:5173/`.

## Scope

- Generic React/Vite UI only: year controls, compare view, layer menu, sample
  markers, metric cards, navigation, and report-preview panel.
- No login, API, database, Earth Engine connection, basemap tiles, GIS geometry,
  TIFFs, GeoJSON, observations, or real calculations.
- Sample values are display placeholders and must not be used as findings.

This directory is intended to be shareable independently. Do not copy files from
the parent project into it unless they have been reviewed for project data and
private identifiers.
