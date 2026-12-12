# Policy GitHub + Local Integration Handoff

## Goal

Combine the policy updates in GitHub PR #34 with the existing local website
configuration. The central product behavior must be:

> Generate policy briefs for every region that has scored suspected changes,
> then show only the brief for the region selected in Step 00.

The seven regions are Pu Luong Karst, Cuc Phuong, Hoa Lu / Trang An, Tam Diep,
Huong Son – Lac Thuy, Kim Bang, and Van Long NR – Dong Tam.

The policy brief is a rule-matched screening output based on scored hotspot
patches and a curated case bank. It is not a model-generated recommendation,
legal advice, or proof that a change occurred. If a region has no scored
hotspots in a comparison, the system must clearly say that no brief is
available; it must not invent one or show another region's brief instead.

## Decisions already made

| Feature | Use |
| --- | --- |
| Region selection | Follow the region selected in Step 00. |
| Year controls | Keep the existing local Change / Hide / Done disclosure and shared year state. |
| Sources | Follow PR #34's deep links to the cited passage or PDF page, with its locator and quote behavior. |
| Review label | Follow PR #34. |
| Policy cases and options | Follow PR #34's expanded 14-case policy bank and matching content. |
| Risk confidence | Follow PR #34's method, while retaining its accurate description (see below). |

### Important meaning of PR #34 risk confidence

PR #34 calculates a data-completeness measure for the single highest-priority
patch at a site: the share of the priority scorer's indicators that have data
for that patch. It is not classifier accuracy, not the classifier's assigned
class probability, and not a summary over every pixel or patch in the region.
Keep the UI wording and caveat aligned with that method. Do not describe this
as region-wide confidence or independent validation.

## Current known starting points

- PR #34 is an open pull request with multiple commits and changes across the
  policy pipeline, web UI, risk display, results, and handover documentation.
- The PR adds deep-linked source citations, raises the brief cap from 3 to 7,
  adds six cases to the 8-case bank, and includes policy/risk result updates.
- The PR's PolicyStep has a separate briefed-site selector and directly visible
  year selectors. Integration must replace the site selector with Step 00
  region binding and preserve the local Change / Hide / Done year disclosure.
- The current local PolicyStep already maps Step 00 region IDs to policy
  pipeline site IDs. Preserve that mapping and its explicit no-brief state.
- The local policy config is set to 7 briefs and the 36 local pair snapshots
  were regenerated from saved hotspot and priority inputs. Those outputs
  currently use the local 8-case bank, so they need regeneration after the
  PR's case bank and source-link changes are integrated.
- Of those 36 local pair outputs, 26 contain seven briefs and 10 contain six.
  Pu Luong has no scored hotspot in those 10 pairs. It must show a clear
  no-brief message for those comparisons rather than another region's brief.
- The PR's regenerated committed result covers its 2025 policy result; do not
  assume that all 36 runtime comparison files are included or updated.
- Existing project files have local uncommitted changes. Review the current
  diff before copying anything. Do not replace whole files blindly.
- Nothing in this integration handoff authorizes GitHub merging, R2 uploads,
  Cloudflare deployment, D1 changes, or changes to secrets/settings.

## Staged integration plan

### Stage 1 — Protect and inventory the local work

1. Keep the working tree as-is; make a separate backup or working branch before
   combining changes.
2. Record the PR head commit and current local revision.
3. Review the complete PR file list and local diff. Mark each change as:
   policy matching/content, source handling, Policy UI, risk UI/calculation,
   generated output, or documentation.
4. Do not overwrite the local PolicyStep or PolicyBox with the PR versions.
   Reconcile only the required features into the existing local design.

### Stage 2 — Integrate the 14-case bank and source handling

1. Bring in the PR's policy case additions and curation metadata.
2. Bring in the deep-link construction for HTML text fragments and PDF page
   anchors, plus source locators and quoted evidence.
3. Keep source URLs, locators, quotes, and source records intact in generated
   data. Ensure the Policy UI follows PR #34's source behavior.
4. Preserve fixed eligibility and transferability rules unless the PR
   explicitly changes a rule. Record any matching-rule changes for review.
5. Review the new legal and precedent cases with the appropriate conservation
   or legal reviewers; automated checks do not replace that review.

### Stage 3 — Integrate all-region generation

1. Set the brief limit to seven, one brief per region with scored hotspots.
2. Keep the policy matching based on that region's scored patches and context.
3. Regenerate each supported baseline/current pair using the matching saved
   hotspot-scoring inputs and scored outputs. There are 36 possible pairs from
   2017–2025 if every distinct earlier/later pair is supported.
4. Do not rerun raster classification or hotspot scoring if the saved inputs
   are the intended current inputs and remain valid. If those inputs changed,
   stop and document the provenance difference before regenerating.
5. Validate every generated file's pair years, config/bank provenance, brief
   site IDs, source metadata, and expected site coverage. Never treat a missing
   region brief as a zero-impact finding.
6. If a region has no scored hotspot for a pair, retain the no-brief condition
   and communicate it in the UI. Do not manufacture an empty policy brief.

### Stage 4 — Integrate the selected-region Policy UI

1. Read the selected region from the shared Step 00 region context.
2. Map each predefined region ID to the matching policy `site_id` explicitly.
3. Render only that region's brief for the currently selected year pair.
4. If the selected region has no brief, show a specific message. Never fall
   back to the first brief in the file.
5. For the Overall landscape selection, ask the user to select one of the
   seven regions; do not silently show an arbitrary site.
6. Preserve the local Change / Hide / Done disclosure, keyboard focus return,
   and shared comparison-year state.
7. Keep Add/Pinned payload fields and report behavior compatible with the
   existing local application.

### Stage 5 — Integrate PR review label and risk display

1. Use PR #34's review-label behavior consistently in the case data and UI.
2. Use PR #34's risk signal styling and confidence method only with precise
   wording: this is scoring-input completeness for the highest-priority patch.
3. Ensure the risk panel does not imply that this value is regional classifier
   accuracy or field validation.
4. Keep unrelated local risk visuals and map behavior unless a specific PR
   change is required and reviewed.

### Stage 6 — Test and reconcile the outputs

1. Run the policy pipeline tests, including selection for every briefable
   site, case eligibility, transferability grades, citations, and source deep
   links.
2. Run the UI test suite and TypeScript/production build.
3. Check PolicyStep with each of the seven Step 00 regions, including a region
   with no brief for a particular pair, an unavailable pair file, and loading.
4. Check the local comparison controls still use Change / Hide / Done and that
   changing years reloads the matching policy pair.
5. Review report pinning and the saved period/site/source/limitations payload.
6. Summarize all changed files, generated pair files, tests, and unresolved
   manual legal/source review. Do not merge or deploy until explicitly approved.

### Stage 7 — Separate local verification from live release

1. First verify the combined local version.
2. For a live release, separately check which pair files are already in R2 and
   prepare an exact non-overwriting update plan for the required runtime keys.
3. Review the static asset allowlist and confirm private runtime data does not
   become public assets.
4. Deploy the web/Worker code only after the user approves the exact release.
5. Upload or replace runtime R2 data only after separate explicit approval.
6. Record deployed version, R2 keys updated, checks, and rollback information.

## Acceptance checklist

- [ ] Every one of the seven regions with scored hotspots gets a brief for each
      supported year pair.
- [ ] The Policy page shows only the brief for the region selected in Step 00.
- [ ] A missing region brief never displays another region's brief.
- [ ] A region with no scored hotspot is reported as having no brief, not as
      having zero risk or no habitat impact.
- [ ] The local Change / Hide / Done year controls remain intact.
- [ ] PR #34 source deep links, locators, and quotes are present and work.
- [ ] PR #34 review-label and 14-case bank behavior are integrated.
- [ ] Risk confidence is described as top-patch scoring-input completeness,
      not regional classifier accuracy.
- [ ] All 36 pair outputs (if required) have current bank/config provenance.
- [ ] Policy and UI tests/build pass; manual source/legal review is recorded.
- [ ] No GitHub merge, R2 upload, Cloudflare deployment, or D1/settings change
      occurs without separate approval.
