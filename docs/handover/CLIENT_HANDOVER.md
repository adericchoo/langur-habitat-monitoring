# Client handover: recreate the website and data in your own accounts

> Cloudflare and GitHub may rename buttons; if a name differs, look for the closest match or see [Cloudflare's documentation](https://developers.cloudflare.com/) and [GitHub Docs](https://docs.github.com/).
>
> **Production values still need confirmation:** this repository contains Worker source, an example Wrangler configuration, a D1 migration, a data manifest template, and earlier handover documents. It does not contain the client-ready Worker config or the developer account’s live values. The tracked docs describe the intended setup but cannot prove which account-level settings are currently active. Items marked **TO CONFIRM WITH DEVELOPER** must be settled before copying data or deploying.

## Big picture

This project has a website (pages you open in a browser), a code repository (the files and change history), map files, and summary data. The web app uses React (a tool for building interactive pages) and Vite (the build tool). A Cloudflare Worker (a small program that handles web requests) serves the built website and private files. R2 (Cloudflare cloud file storage) holds runtime files; D1 (a SQL database) holds app sign-in records. The repository contains Earth Engine (Google's geospatial processing platform) examples and Python processing code, but private inputs and many generated outputs are transferred separately.

The Worker source maps `/basemap/*`, `/rasters/*`, `/data/*`, and `/dev/*` requests to the `PRIVATE_FILES` binding (a named connection to a storage service) for a private R2 bucket. The Worker also serves the website, checks sign-in, and uses the `DB` D1 binding for authentication. The example config gives binding structure, but not the live account’s bucket name, database ID, Worker name, Access policy, or secret values.

```text
Client browser
     |
     +--> Cloudflare Worker --> static website files (React/Vite build)
     |          |
     |          +--> Cloudflare Access and app sign-in (Access and D1)
     |          +--> private R2 binding for /basemap/, /rasters/, /data/, /dev/
     |
GitHub repository --> reviewed build --> Worker version
Earth Engine and private local inputs --> pipeline/export --> private data package --> R2

The repository has an example configuration; the live account values and settings must be supplied by the developer.
```

| Developer's setup | What you create | Name to use | How it is filled |
|---|---|---|---|
| GitHub source repository | A private repository in your GitHub account | Choose a name; use the supplied source URL `<DEVELOPER_REPO_URL>` | Copy/import the approved repository after the developer grants access or sends an approved archive. |
| Worker with static assets | One Worker project is described by the example config; live project name and account values are not in GitHub | Developer-approved Worker name | Connect the reviewed GitHub branch and deploy the reviewed Worker plus `web/dist`. |
| Private R2 | One private R2 binding is present in the example config | `<YOUR_BUCKET_NAME>` | Copy the approved manifest and bind it to the Worker using the reviewed config. |
| D1 | One D1 binding and one authentication migration are in the repo | Developer-approved database name | Create a client D1 database and apply the tracked migration; create the first administrator using the approved setup route. |
| Access and domain | Access is expected by handover docs; account policy and domain are not in source control | `<YOUR_DOMAIN>` | Recreate only the written client-approved policies and records. |

## Repository inventory: what is and is not established

The tracked Worker files provide a better inventory than the dashboard settings. Names below are code binding names, not account or bucket names.

| Resource type | Evidence in current `origin/main` | What you create / fill |
|---|---|---|
| Cloudflare Worker | Worker source and `backend/edge/wrangler.example.jsonc`; static assets binding `ASSETS`. No Pages configuration found. | Create one client Worker from the reviewed example; use the developer-confirmed Worker name. |
| R2 | One `PRIVATE_FILES` R2 binding in the example config. Worker serves `/basemap/*`, `/rasters/*`, `/data/*`, `/dev/*` from this private binding. | TO CONFIRM WITH DEVELOPER: actual bucket count, name, location and storage class. Create the approved client bucket `<YOUR_BUCKET_NAME>` and bind it as `PRIVATE_FILES`; confirm all actual objects and prefixes against the data manifest. |
| D1 | One `DB` binding and tracked `backend/edge/migrations/0001_auth.sql` for app authentication. | TO CONFIRM WITH DEVELOPER: client database name/ID and whether existing account records should move. Create the database, update the example config, then apply the migration. The migration supplies schema, not the developer's account records. |
| KV, Queues, Durable Objects, cron | No declarations found in the Worker config/source. | Do not create any unless the developer separately confirms they are in use. |
| Worker/API names | Worker source contains `/api/setup/first-admin`, `/api/login`, `/api/logout`, `/api/session`, `/api/healthz`, `/api/admin/users`, and user update/enable/disable route patterns. It routes data prefixes through the private R2 binding. | Use the supplied config and current route implementation; do not expose R2 directly. |
| Cloudflare Access, DNS, custom domain, WAF/rate limits | Access (Cloudflare sign-in protection) is referenced by handover docs; WAF (web application firewall) and DNS/domain records are account-level settings. | TO CONFIRM WITH DEVELOPER: policy, protected routes, exact domain, DNS and any additional firewall/rate rules. |
| Environment and secret names | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_SOURCE_DIR`, `R2_UPLOAD_WORKERS`, `GEE_SERVICE_ACCOUNT_JSON`, `FIRST_ADMIN_SETUP_SECRET`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `ADMIN_EMAILS`, `USER_EMAILS`, `APP_BASE_URL`, `LLM_BASE_URL`, `VITE_TILES_BASE_URL`, `VITE_BASEMAP_TILES`, and `VITE_BASEMAP_TILES_2000` appear in examples/docs/source. | Names only. TO CONFIRM WITH DEVELOPER: which names are required for each build/runtime environment and which are secrets. Never copy values into GitHub. |
| Data paths | Worker R2 prefixes are `/basemap/`, `/rasters/`, `/data/`, and `/dev/`. The app/data docs describe year tile paths and aggregate JSON outputs. | Copy only keys listed in the completed `docs/handover/data_manifest.template.csv`; preserve relative keys. |
| Example data keys | `basemap/tiles-YEAR/{z}/{x}/{y}.png`, `data/forest_loss.json`, `data/habitat_loss.json`, `data/annual_compare.json`, `data/fragmentation_YEAR.json`, `data/drivers/drivers_YEAR.geojson`, `dev/habitat_patches_YEAR.geojson`, `dev/habitat_corridors_YEAR.geojson`, plus raster objects under `rasters/`. | These are contract examples, not a complete live inventory. Copy only manifest-listed objects. The Worker README treats the R2-backed prefixes as private and served through the Worker. |
| GitHub automation | `.github/workflows/web-ci.yml` runs `npm ci`, typecheck, and build; no deploy command is in that workflow. | Cloudflare Workers Builds settings are configured in the dashboard and must be confirmed separately. |

The repository documents private Earth Engine assets and the study-area boundary as owner-controlled inputs outside GitHub. The exact source exports and working rasters must be listed in the data manifest; do not assume that every source file is already in R2.

## Items to confirm with the developer before setup

The following details cannot be safely copied from a public example. Ask the developer to provide them in a private handover channel:

- **TO CONFIRM WITH DEVELOPER:** the source repository URL, whether it supports **Use this template**, and the client’s approved branch/access method.
- **TO CONFIRM WITH DEVELOPER:** the live Worker name and count, whether separate staging and production Workers exist, and the client config file to create from the example.
- **TO CONFIRM WITH DEVELOPER:** the R2 bucket count and names, location/storage class, exact object keys and prefixes, and the public/private classification for every object.
- **TO CONFIRM WITH DEVELOPER:** the source bucket and read-only transfer credential, approved destination bucket, completed manifest, expected file counts/sizes/checksums, and whether any `/dev/` objects should be copied.
- **TO CONFIRM WITH DEVELOPER:** whether existing D1 account records should be transferred or recreated, and the secure export/import method if they must move.
- **TO CONFIRM WITH DEVELOPER:** the Access application/policy, protected paths, user groups, domain/DNS records, and any WAF, rate-limit, or cache rules.
- **TO CONFIRM WITH DEVELOPER:** the GitHub repository/branch connected to Workers Builds, production and preview behavior, and whether a push can deploy automatically.
- **TO CONFIRM WITH DEVELOPER:** which listed environment-variable names are required in build time or runtime, and which secret values will be sent securely.
- **TO CONFIRM WITH DEVELOPER:** private Earth Engine assets, study-area boundary filename/path, required rasters, export provenance, and the data package to transfer.
- **TO CONFIRM WITH DEVELOPER:** the required backup, verification, gradual rollout, and rollback procedure for the client account.

## Information to collect

Fill this in on paper or in a private password manager. Do not put secret values in GitHub.
Cloudflare and GitHub costs may apply. Check current pricing on [Cloudflare pricing](https://www.cloudflare.com/plans/) and [GitHub pricing](https://github.com/pricing) before enabling paid services.

| Item | Your value |
|---|---|
| Cloudflare account email | ______________________________ |
| Cloudflare account ID | `<YOUR_ACCOUNT_ID>` |
| GitHub account email | ______________________________ |
| Private GitHub repository name | ______________________________ |
| Website / Worker project name | TO CONFIRM WITH DEVELOPER: exact client Worker name |
| Destination R2 bucket(s) | `<YOUR_BUCKET_NAME>` (one row per confirmed bucket) |
| Website domain, if any | `<YOUR_DOMAIN>` |
| Developer contact for access, data and approvals | ______________________________ |

### Never share or post publicly

- API tokens, access keys, secret access keys, passwords, recovery codes, or login codes.
- Private source-bucket access keys or links that grant access to data.
- Private study-area boundaries, precise animal records, or partner data.
- Keep secret values in a password manager or enter them only in the Cloudflare screen that asks for them. Never paste them into GitHub, a public issue, or ordinary email/chat.

## Part 1 — Create and secure Cloudflare (about 10–20 minutes)

1. Open [Cloudflare sign-up](https://dash.cloudflare.com/sign-up) and create an account using your own email.
2. Confirm the email address using the message Cloudflare sends you.
3. Open your account profile, choose **Authentication**, and turn on two-factor authentication (2FA: a second sign-in check in addition to your password). Save recovery codes in your password manager. See [Cloudflare sign-in security](https://developers.cloudflare.com/fundamentals/account-and-billing/account-security/).
4. Open the account menu and find **Account ID**. Copy it into the private Information to collect table above. Do not put the real value in GitHub.
5. Do not add or transfer a domain yet. First complete the inventory and confirm whether the site uses one.

## Part 2 — Create your GitHub copy (about 15–30 minutes)

GitHub is an online home for source files and their change history. A repository is one project stored there.

1. Create a personal account at [GitHub](https://github.com/signup), confirm your email, and enable [two-factor authentication](https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa).
2. Ask the developer for access to `<DEVELOPER_REPO_URL>` and confirm whether it is a template repository. The repository is represented by the supplied placeholder because the safe source URL and client access method must be provided directly by the developer.
3. If the developer confirms **Use this template** is available, open the repository, choose **Use this template**, then **Create a new repository**. Choose your own account as owner, choose a name, and set visibility to **Private** before creating it. Read [GitHub's template instructions](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template).
4. If it is not a template, ask the developer whether to import or fork it. For an independent copy, use GitHub's import flow only after the developer gives you access to the source. A fork may retain a link to the original project and is not always the right private handover choice. Do not change the source repository's visibility.
5. Open your new repository and check that its visibility says **Private**. Do not add `.env` files, access keys, private data, rasters, or generated data.
6. The checked-out repository has ignore rules for `.env` files, rasters, basemap tiles, local data, and several generated-output folders. This is a safeguard, not proof that every branch or repository history is free of sensitive material. **TO CONFIRM WITH DEVELOPER:** the approved source branch and a repository-history security review before the client copy is made.

## Part 3 — Create R2 buckets (about 10 minutes per bucket)

R2 is Cloudflare's object storage (cloud file storage). The example Worker config has one private R2 binding named `PRIVATE_FILES`. The account-specific bucket name and whether the developer uses any additional buckets are not in GitHub. Ask the developer for the completed object manifest before creating or copying data.

For every confirmed destination bucket:

1. In the Cloudflare dashboard, open **R2 Object Storage**.
2. Choose **Overview**, then **Create bucket**.
3. Enter the developer-approved name, such as `<YOUR_BUCKET_NAME>`. Bucket names cannot be renamed later.
4. Choose the storage location and storage class only after the developer confirms the source setting and any data-residency requirement. If no residency rule applies, ask whether Cloudflare's automatic location is acceptable. Because the Worker reads through its private binding, do not enable a public R2 URL or add CORS rules unless the developer gives an approved reason and exact policy.
5. Choose **Create bucket** and check that the new bucket appears in the list.
6. Keep public access off unless the developer's reviewed route inventory explicitly says a prefix or bucket must be public. Private data should stay private. Do not guess CORS (browser cross-site access) rules.

See [Create R2 buckets](https://developers.cloudflare.com/r2/buckets/create-buckets/), [R2 data locations](https://developers.cloudflare.com/r2/reference/data-location/), [public bucket access](https://developers.cloudflare.com/r2/buckets/public-buckets/), and [CORS settings](https://developers.cloudflare.com/r2/buckets/cors/).

## Part 4 — Create narrowly scoped R2 keys (about 10 minutes per token)

An API token is a password-like key for a tool. A bucket-scoped token limits which objects that tool can read or change.

1. In R2, open **Overview** and find **Manage R2 API tokens** (the label may vary).
2. Create a separate token for the task the developer specifies. Choose **Object Read and Write** only for the destination bucket that needs uploads. Restrict it to the selected bucket; do not grant access to all buckets.
3. For a source-copy job, ask the developer to provide a separate read-only source credential. Never reuse a write token as the source credential.
4. When Cloudflare shows the Access Key ID and Secret Access Key, copy them immediately into your password manager. The secret is shown only once. Do not paste them into this document or GitHub.
5. Tell the developer when the transfer is complete so temporary source access can be revoked.

See [R2 API token authentication](https://developers.cloudflare.com/r2/api/tokens/).

## Part 5 — Copy approved data to your R2 (allow 30 minutes plus transfer time)

The Worker source and `docs/handover/DATA_TRANSFER.md` describe one private R2 bucket behind the Worker. The URL prefixes `/basemap/`, `/rasters/`, `/data/`, and `/dev/` map to the `PRIVATE_FILES` binding. Use `docs/handover/data_manifest.template.csv` to record the exact source and destination object keys, purpose, privacy class, size, and checksum. The manifest must be filled by the data owner; it contains no live private inventory by default.

1. Ask the developer for a completed manifest (file checklist) listing each source key (the object's folder-like name), purpose, public/private classification, size, SHA-256 checksum (a file fingerprint), and the destination key. JSON is a structured text file; GeoJSON is a JSON file containing map shapes. The tracked `docs/handover/data_manifest.template.csv` is a blank template; the developer must send a completed, safe manifest separately.
2. Ask the developer to confirm which prefixes to copy. The Worker maps `/basemap/`, `/rasters/`, `/data/`, and `/dev/` to the private R2 binding. Confirm from the completed manifest which exact objects are required. The developer must confirm whether any `/dev/` objects belong in the client package.
3. For an R2-to-R2 transfer, use Cloudflare's **R2 data migration / Super Slurper** only after the developer confirms that the source access key is read-only, the source and destination mappings, and the privacy class of every prefix.
4. In the Cloudflare dashboard, open **R2 data migration**, choose **Migrate files**, and select **Cloudflare R2** as the source provider. Enter the source bucket `<SOURCE_BUCKET_NAME>` and the source credentials supplied securely by the developer.
5. Enter the destination bucket `<YOUR_BUCKET_NAME>` and the destination credentials created in Part 4. Set the source prefix only to the prefix approved by the developer.
6. Review the source and destination names and the prefix before starting. Under the overwrite option, choose **Skip** for existing objects. Do not choose overwrite.
7. Start the migration and wait for its status to show completion. Repeat with one approved prefix at a time. Super Slurper copies objects and does not delete the source.
8. Compare destination file counts and total bytes with the developer's completed manifest. For each file, compare its SHA-256 when the transfer tool or developer-provided verification method supports it. If counts, sizes, or fingerprints differ, stop and tell the developer; do not repair by overwriting.
9. Tell the developer when the checks pass so they can revoke the temporary read-only source token.

See [Cloudflare Super Slurper](https://developers.cloudflare.com/r2/data-migration/super-slurper/). Cloudflare's current guide says the migration's overwrite choice includes **Skip**; verify the screen before starting.

## Part 6 — Other Cloudflare resources (about 15–60 minutes per confirmed resource)

The repository includes a Worker source file, an example Wrangler config, a D1 authentication migration, and staging/deployment instructions. It does not include the developer’s live database contents, client-ready resource IDs, Access policy, DNS settings, secret values, or Workers Builds dashboard settings. The example config has no separate named staging and production environment blocks; the release guide uses versioned Worker deployments and traffic percentages.

- **Worker project:** the tracked example is one Worker with static assets, one private R2 binding, and one D1 binding. **TO CONFIRM WITH DEVELOPER:** the live Worker name, account, and whether there are separate production/staging Workers.
- **D1 database:** one `DB` binding and migration `backend/edge/migrations/0001_auth.sql` are tracked. The migration defines authentication tables; it does not copy the developer’s account rows or sessions. Ask the developer whether accounts should be recreated or securely transferred. If no user-data transfer is approved, create the new database, apply the migration, and set up the first administrator.
  If account rows must move, the developer must export them and provide an approved import procedure over a secure channel; never copy passwords or sessions into the repo. The SQL migration alone is not a user-data transfer.
- **KV, Queues, Durable Objects, scheduled/cron triggers:** no definitions were found. Create none unless the developer supplies the resource list and required data or setup steps.
- **Custom domains, DNS, Access, WAF, rate limits, cache rules:** these are account-level settings and are not represented by the checked repo. **TO CONFIRM WITH DEVELOPER:** exact rules and which routes they protect.
- **Other data:** private Earth Engine assets and local boundary inputs are not in the GitHub checkout. They require a secure owner-to-client transfer and any required Google Earth Engine access. Do not put them in a public repository.

For each resource the developer confirms, record its new client-side name in the Information to collect table and ask which items are copied, migrated from a schema, set manually, or not needed.
See [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) for the Cloudflare migration model.

## Part 7 — Build and connect the website (about 30–60 minutes; blocked until deployment details arrive)

A build turns the website source into files that a hosting service can serve. This repo's `web/package.json` defines `build`, `typecheck`, and `test` scripts. The GitHub Actions workflow runs `npm ci`, `npm run typecheck`, and `npm run build` from the web project. The build output is `web/dist`.

The repository targets a Cloudflare Worker with static assets and R2/D1 bindings, not Pages. It has `backend/edge/wrangler.example.jsonc`, but not the client’s deployable `backend/edge/wrangler.jsonc` containing the client’s resource identifiers. It also cannot show which GitHub repository/branch or Workers Builds settings are connected in the developer’s dashboard. Those values must be supplied before first deployment.

1. **Stop before deployment. TO CONFIRM WITH DEVELOPER:** provide the reviewed client `backend/edge/wrangler.jsonc`, Worker name, D1 database ID, R2 bucket mapping, Access policy, build/deploy settings, and rollback procedure. Never put actual identifiers or secret values in the public example config.
2. After those files/settings are supplied and reviewed, use the developer-confirmed GitHub repository and branch. In Cloudflare open **Workers & Pages**, select the client Worker, then **Settings > Builds > Connect**. Choose GitHub, authorize the Cloudflare GitHub app, and select the client's private repository. Set the root directory to the repository root and enter only the build/deploy commands confirmed by the developer. The tracked release guide uses `npm ci --prefix web`, `npm run typecheck --prefix web`, `npm test --prefix web`, and `npm run build --prefix web`; it also describes a staging step before Worker deployment. Follow that guide after the developer provides the client config. See [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) and [Build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
3. This repository is a Worker project, not Pages. Use the Worker build connection. Set the build output through the reviewed staging process: `backend/deployment/prepare_staging_site.py` prepares `backend/deployment/staging-site`, and the example Wrangler config points its `ASSETS` binding to that directory. The source config is an example; first create the client config using the developer-approved resource names and IDs.
4. To build locally, open Terminal or PowerShell on your computer at the copied repository folder and run one command at a time: `npm ci --prefix web`, `npm run typecheck --prefix web`, `npm test --prefix web`, `npm run build --prefix web`, then `python backend/deployment/prepare_staging_site.py`. The last command prepares the Worker asset folder. `npm ci` installs the dependency versions recorded in the lockfile. Stop if any command reports an error; do not install packages by another method without developer approval.
5. The repository's `.github/workflows/web-ci.yml` runs install, typecheck, and build checks; it does not deploy Cloudflare. Workers Builds can build and deploy on pushes if enabled in the Cloudflare dashboard. **TO CONFIRM WITH DEVELOPER:** the connected repository/branch, preview behavior, production branch, and whether a push can reach production. Do not push expecting a preview or production behavior until confirmed. For a release, follow the version upload, canary, verification, and rollback instructions in `docs/handover/RELEASE.md`.
6. If you cannot connect GitHub, ask the developer for the approved local package and exact upload command. The tracked release guide uses Wrangler (Cloudflare's command-line deployment tool) with the client's reviewed config. A direct static-asset upload is not enough by itself: the application also needs Worker routes, authentication, R2 and D1 bindings. See [Worker static asset direct uploads](https://developers.cloudflare.com/workers/static-assets/direct-upload/).

## Part 8 — Domain and DNS, if needed (about 30–90 minutes; optional)

A domain is the address people type into a browser. DNS is the system that directs that address to a service. The repo does not identify the live domain or DNS records.

1. Ask the developer whether to use a new address or move an existing one. Write the approved address as `<YOUR_DOMAIN>`.
2. Do not change nameservers, DNS records, or a live custom domain until the developer confirms the exact record values and a maintenance window. A change can interrupt the existing site.
3. If a custom R2 domain is confirmed, open the destination bucket's **Settings > Custom Domains**, select **Add**, enter `<YOUR_DOMAIN>`, review the DNS record Cloudflare proposes, and connect only after approval. Do not make a private data bucket public to make a URL work.
4. Verify HTTPS and the expected access behavior after the developer-approved change.

See [Cloudflare R2 custom domains and public access](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [Cloudflare DNS documentation](https://developers.cloudflare.com/dns/).

## Part 9 — Security and access rules (about 15–60 minutes)

The Worker and handover docs expect Cloudflare Access in front of the site, and the Worker also has its own app login backed by D1. The Worker source defines API paths for first-admin setup, login, logout, session status, health, and administrator user management. R2-backed paths are `/basemap/*`, `/rasters/*`, `/data/*`, and `/dev/*`. The exact Access application, policy membership, DNS hostname and any WAF/rate-limit rules are dashboard settings and are not in GitHub. Do not disable an access gate when a page or data request returns 403.
The Worker code implements login/session and administrator checks. Its README says R2-backed data routes require an administrator session during staging. Ask the developer to confirm the client production roles and Access policy before inviting users.

1. Ask the developer for the Access application and policy inventory, the protected routes, and the intended client user groups. **TO CONFIRM WITH DEVELOPER:** the actual policy and protected hostname; the Worker code alone does not recreate the account-level Access application.
2. Recreate only the approved policies in the client's account. Test with an authorized client account and confirm that private data is not public.
3. Keep separate named users where possible. Grant the developer temporary access only when needed, then remove it after handover approval.

See [Cloudflare Zero Trust Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-apps/).

## Part 10 — Updating data later (about 30 minutes plus processing and transfer time)

The reviewed definition in `docs/handover/PIPELINE.md` and the current metric script is **Forest = classes 1 + 2 (plain forest plus karst forest, total tree cover)** and **Habitat = class 2 (karst forest)**. Forest includes Habitat; do not add the two totals together. Internal changes between classes 1 and 2 are not Forest loss or gain.

1. Read the tracked `docs/handover/PIPELINE.md` before processing. It describes the intended run order and output contract. Use the reviewed arguments in that guide, and confirm the client’s exact raster files and boundary before running.
2. The study-area boundary is a required private input. It is not tracked here. The expected path in the pipeline docs is `data/study_areas/habitat_areas.geojson`; the file itself is private and not tracked. The developer must transfer it securely and confirm that the client places it at the documented path; do not put the geometry in GitHub.
3. `habitat_loss.py` writes the generated Forest JSON beside its CSV under the configured output folder (normally `pipeline/metrics/outputs/forest_loss_2017_2025.json`). The tracked pipeline guide says the final runtime name `data/forest_loss.json` is a manual copy/rename step, not an automatic script step. Back up the existing object first, compare the JSON schema and values, and use only the developer-approved destination key.
4. Before any replacement, save and verify a separate backup of the existing destination object. Follow `docs/handover/RELEASE.md`; use new keys for new data where possible and never overwrite without a verified backup and written approval.
5. After an approved update, compare the checksum, test the client site, and keep the previous Worker version and old data backup available. Follow the client-specific rollback details supplied by the developer.

The repo also includes Python scripts for habitat loss, fragmentation, patches, corridors, quarry drivers, and public-safe Earth Engine examples. Private input assets and owner-controlled Earth Engine exports must be transferred separately; use the manifest for the exact data package.

## Part 11 — Keep the setup safe (about 10–20 minutes)

1. Store Cloudflare and GitHub recovery codes and R2 credentials in a password manager.
2. Review who has access to the GitHub repository, Cloudflare account, R2 buckets, and Earth Engine project.
3. Ask the developer to confirm the final list of users and services that should retain access. Remove temporary access only after the client and developer agree that the transfer is complete.
4. Rotate a token if it was exposed, pasted into a repository, or sent through an unsafe channel. Revoke unused transfer tokens after the developer confirms the copy is complete.
5. Keep the developer contact and the approved rollback instructions with the private handover records.

## Part 12 — Attribution and licences (about 15–30 minutes)

The code is licensed under MIT. `docs/handover/ATTRIBUTION.md` contains the repository's current attribution notes, including WDPA (World Database on Protected Areas), and asks the client to confirm provenance and licence terms for each data source.

1. Read the tracked `docs/handover/ATTRIBUTION.md` and preserve its attribution requirements.
2. **TO CONFIRM WITH DEVELOPER:** provenance, permitted use, required attribution text, and licence terms for WDPA and every satellite, boundary, validation, partner, or derived dataset.
3. Do not assume the code licence also grants rights to the data. Add the approved attribution to the client's documentation and any display that the licence requires.

See the repository's `LICENSE` and [Protected Planet data terms](https://www.protectedplanet.net/en/legal).

## Troubleshooting

| What you see | What to check |
|---|---|
| Blank map | Confirm the site build completed, the browser can load the map tile URL, and the developer-approved tile URL is set. Do not make a private bucket public. |
| Map appears but data is missing | Check whether the expected `/data/` object exists at the confirmed destination key and whether the Worker/hosting route is configured. The Worker source maps these prefixes to R2, but the developer must confirm the destination objects and client config. |
| 403 (access denied) | Sign in with the approved account and check the developer-approved Access policy. Do not bypass or disable the gate. |
| 404 (not found) | Compare the requested path with the approved manifest and key mapping. A browser URL path is not automatically the same as an R2 key. |
| Copy job fails | Check the source/destination bucket and prefix, that the source token can list/read, that the destination token can write, and the migration job status. Do not select overwrite to “fix” a failure. Ask the developer if the error persists. |
| Build fails | Confirm Node.js and npm are installed and use the version the developer supports. Run the commands in `docs/handover/RELEASE.md`; remove private paths or values before sending an error to the developer. |
| Site does not update | Check the GitHub workflow result and the Cloudflare build/deploy status. The repository workflow does not deploy Cloudflare; the production connection is **TO CONFIRM WITH DEVELOPER**. |

## Is it working?

- [ ] You can sign in to your own Cloudflare and GitHub accounts with 2FA enabled.
- [ ] Your source repository is private and the developer approved its contents.
- [ ] Each required R2 bucket exists under your account and has the approved privacy settings.
- [ ] The approved manifest's objects, counts, sizes, and checksums match the destination.
- [ ] Any database or other service exists only if the developer confirmed it is required, and its approved data/schema was transferred.
- [ ] The Worker/Pages project, bindings, routes, Access rules, and environments match the developer's written inventory.
- [ ] The approved domain and DNS setup works over HTTPS, if a domain is used.
- [ ] Open the new site and confirm the map, charts, and downloads load with the intended access controls.
- [ ] The developer confirmed the rollback procedure and the temporary source token was revoked.

## Glossary

- **API token:** a password-like key that lets a tool perform specified actions.
- **Binding:** a named connection from a Worker to a service such as an R2 bucket.
- **Build:** the process that turns source code into files the website can serve.
- **CORS:** browser rules that control requests from one website address to another.
- **DNS:** the directory that sends a website address to the right service.
- **D1:** Cloudflare's database service; this repo includes a Worker D1 binding and an authentication schema migration.
- **Durable Object:** a Cloudflare service for stateful coordination; none is declared in the checked config.
- **Queue:** a service for passing background jobs between programs; none is declared in the checked config.
- **KV:** Cloudflare's key-value store; none is declared in the checked config.
- **Earth Engine (GEE):** Google's platform used by the documented geospatial examples and private processing work.
- **GeoJSON:** a text file format for map shapes. It can contain sensitive geometry, so do not publish private boundaries.
- **GitHub Actions:** GitHub's automatic checks that run when code changes.
- **KV:** Cloudflare's key-value storage service; no KV declaration was found here.
- **Manifest:** a checklist of files with their expected names, privacy category, sizes, and checksums.
- **R2:** Cloudflare's cloud object storage for files.
- **Secret:** a private value used to sign in or authorize a service.
- **Super Slurper:** Cloudflare's tool for copying objects from a supported source storage provider to R2.
- **Vite:** the tool that builds this repository's web app.
- **Worker:** a small Cloudflare program that can handle web requests and connect to services. Worker source and an example config are tracked; the Worker’s production identifiers and account-level settings are not.
- **WAF:** a web firewall that can block unwanted requests.
- **WDPA:** the World Database on Protected Areas.

## Handover completion checklist

### Accounts and code
- [ ] Client Cloudflare account created, secured with 2FA, and account ID recorded privately.
- [ ] Client GitHub account created, secured with 2FA, and approved private repository created.
- [ ] Developer confirmed branch, source history, and repository scan.

### Cloudflare resources and data
- [ ] Developer supplied a complete live resource inventory and the client recreated each confirmed resource.
- [ ] R2 bucket(s), names, location, storage class, privacy settings, CORS, and bindings confirmed.
- [ ] Every approved data prefix copied and checked against the tracked manifest template after the developer filled it.
- [ ] D1/KV/Queue/Durable Object data migrated only if listed; migrations or schema checked.
- [ ] Private boundary, Earth Engine assets, and other private inputs securely transferred if required.
- [ ] Temporary source read-only token revoked after verification.

### Deployment and security
- [ ] Worker/Pages choice, GitHub connection, build settings, production/staging environments, and deployment trigger confirmed.
- [ ] All approved environment-variable names and secrets added directly in the proper Cloudflare screen; no values in GitHub.
- [ ] Access/WAF/rate-limit rules and protected routes tested.
- [ ] Domain, DNS, SSL, and R2 custom domains checked if used.
- [ ] Rollback procedure tested or documented with the developer.

### Final test and sign-off
- [ ] Open the new site and confirm map, charts, and downloads load.
- [ ] Confirm private data is still gated and public data is intentionally public.
- [ ] Client and developer agree that the handover is complete.

## Appendix A — For the developer

### Owner transfer checklist

1. Decide which Cloudflare resources and R2 prefixes are in scope. Send the client a sanitized inventory with counts/types and names only through an approved secure channel.
2. Create a read-only token per source bucket, restricted to the bucket and with an expiry if available. Provide the source bucket name and key scope separately from the token.
3. Send credentials and secret values to the client through a secure secret-sharing channel, never ordinary email/chat or GitHub. Provide the client with the correct destination permissions and values separately.
4. Export D1/KV or other service data if those resources are in scope. Send the export and the instructions/checksums securely. Confirm which resources cannot be copied in the dashboard.
5. Send private inputs, including the study-area boundary, and arrange authorized Earth Engine access where required.
6. Complete a manifest with approved keys, purposes, public/private status, sizes, and SHA-256 checksums. Fill in the tracked `docs/handover/data_manifest.template.csv` and send the completed manifest securely to the client.
7. Reconcile the Forest definition discrepancy: the tracked `docs/handover/PIPELINE.md` says classes 1 + 2, while the tracked `pipeline/metrics/habitat_loss.py` and `pipeline/metrics/README.md` in this branch still describe class 1 for Forest. Supply the reviewed code and approved run/copy instructions before asking the client to regenerate or publish data.
8. Confirm the actual production Worker/Pages project, Wrangler configuration, bindings, route mapping, secrets/variables names, domain/DNS, Access/WAF rules, and rollback procedure. None of these deployment details is fully represented in this checkout.
9. After the client confirms copy verification, revoke temporary read-only source tokens, rotate any shared credentials, and remove temporary client access only after both sides approve.
10. Do not change or delete the developer's own resources during the client setup.
