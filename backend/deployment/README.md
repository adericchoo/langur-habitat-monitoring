# Private staging handoff

Status: local preparation only. Nothing in this directory has been uploaded.

Run `cd C:\studio\web; npm.cmd run build`, then
`cd C:\studio; python backend\deployment\prepare_staging_site.py`.

`staging-site/` contains only compiled HTML, JavaScript, CSS, and fonts. The
normal `web/dist/` is not a reviewed deployment package. Vite's `publicDir`
is now disabled, and this helper still applies an explicit two-path allowlist
to guard against future build configuration changes.

This shell is not a functioning hosted site yet. Production `/api/session`
has no deployed route. Map overlays gated by `import.meta.env.DEV` are absent
from production. Basemap, raster, driver, fragmentation, policy, and risk
files need private hosting and authenticated routes. The Earth Engine Cloud
Run job is separate and does not yet have a website API. Configure Cloudflare
Access for an approved user allowlist and private R2 delivery before any
restricted files are uploaded. Review derived files for precise locations
with the data owner before uploading them.

Do not push this local project, its inputs, or the generated site to GitHub.
