# AIForGood Policy Page — Visual Redesign Brief

This document explains the Policy page as it works today. Use it as product context when asking Perplexity for visual-design feedback. The page is part of a habitat-screening website; it is not a policy approval or legal-advice tool.

## What the page is for

The Policy page turns a selected **land-cover comparison period** into a short, sourced briefing of policy instruments and precedents that may be relevant to the highest-priority suspected-change sites. It helps a conservation team review possible responses and decide what needs partner, field, or legal follow-up.

The page does **not** calculate whether a policy will work, estimate its impact, or automatically recommend that it be adopted. It matches prepared hotspot attributes to a curated case bank using fixed rules.

## Where it sits in the website

- It is Step 04, **Policy**, in the same map-based workflow as Habitat loss, Fragmentation, Habitat risk, and Report.
- The policy content appears in a scrollable side panel while the map remains part of the app shell.
- The panel header has the title “Policy,” the selected comparison period, the subtitle “suspected change · policy screening,” and a count of report items pinned across the app.
- The active region selected at the start of the workflow does not filter this page. The page has its own “Briefed site” selector, populated from the saved policy brief.

## What the year selectors mean

The **Baseline** and **Current** selectors choose the two land-cover years compared by the analysis. They do not mean that a policy started or ended in those years.

Changing either year loads the saved result for that pair. It does not run the GIS or policy pipeline in the browser. The app keeps the pair in ascending order and prevents both selectors from resolving to the same year.

The available years are 2017–2025. There are 36 possible distinct pairs, and the local runtime currently contains one saved policy JSON for each pair:

`web/public/dev/policy-briefs-{baseline}-{current}.json`

In the hosted app, the `/dev/` request is served from private R2 through the Cloudflare Worker and is restricted to admin accounts during staging.

## How the data is prepared

The saved result comes from a local, rule-based pipeline:

1. Compare the two years of 10 m land-cover classification to create suspected-change hotspots.
2. Score those hotspots with the priority-scoring pipeline.
3. Rank sites by their highest-priority hotspot and brief at most the top three sites.
4. Group each site’s patches by their matching context, including change driver, protection/designation status, quarry-licence status, and langur-occupancy evidence.
5. Match each group to eligible cases in `pipeline/policy-bank/policy_cases.yaml` using the fixed rules in `policy_bank.py` and `policy_config.yaml`.
6. Save the pair-specific JSON for the website to display.

Because the pipeline uses saved inputs and fixed rules, selecting a different year pair displays that pair’s saved run; it does not regenerate or independently validate the result.

## What appears on the page

### Site-level summary

- A selector lists the sites included in the saved brief. These are the top-ranked sites from that run, not every study area.
- The summary shows the number and area of suspected patches, plus the site’s highest priority score and tier.
- Each group heading shows its patch count and the context used to group those patches.
- A caveat says the result is screening output and that Save Vietnam’s Wildlife (SVW) reviews briefs before use.

### Policy-option cards

Each option card can show:

- Option name and country/jurisdiction.
- A short description.
- A grade label and “SVW review pending” marker.
- Clickable source links, with source title and locator.
- “How it fits” explanation.
- “Limitations,” including condition checks and their current statuses.
- An **Add / Pinned** control to include the option in the Report step.

The current card does not show every field in the JSON. In particular, the curated evidence narrative and outcome field are not displayed as separate sections; the source links and limitations are visible.

At most two instruments and two precedents are included per group. The bank orders eligible options by transferability grade, then favors Vietnam-based cases before other jurisdictions.

## What the grades mean

- **Already in place here:** the case bank identifies the measure as already present at the site; review whether it is working.
- **Ready to raise:** all listed preconditions are marked met.
- **Conditions to confirm first:** one or more preconditions are partial or unknown, and none is marked unmet.
- **Needs groundwork first:** at least one precondition is marked unmet.

Some preconditions come from hotspot attributes. Others are curator-entered statuses in the case bank. Missing hotspot attributes may be treated as assumptions for matching, with conditional wording and caveats.

These grades describe the status of prerequisites in the saved desk-screening run. They are not confidence scores, effectiveness estimates, or approvals.

## Report pinning

Pressing **Add** pins an option to the shared Report step. The saved report item includes the option name, grade, comparison years, briefed site, sources, and screening limitations. The header count reflects all pinned report items, not only policy options.

## Loading and unavailable states

- While the pair JSON is being fetched, the panel displays a loading message for that year pair.
- If the file is missing or fails validation, the panel explains that hotspot, priority, and policy processing is needed for that pair before options can be added to a report.
- After data loads, the site selector defaults to the first brief in the saved output.

## Important limitations to preserve in a redesign

- A patch is a **suspected** land-cover change, not a field-confirmed event.
- Only the top three ranked sites receive briefs; omitted sites are not evidence-free or necessarily unimportant.
- Policy cases are curated examples matched by rules, not personalized legal recommendations.
- The case bank is provisional and options are marked SVW review pending. Legal and partner review is required before client use.
- Some governance attributes can be unknown or assumed. The interface should make those conditions visible instead of making a match look certain.
- The baseline/current pair is the analysis window. It is not the policy’s effective period.
- The page does not show a policy’s measured outcome for the selected site or claim that a proposed option would prevent the mapped change.

## Visual-design goals

A redesign should make the following easy to scan, in this order:

1. Which comparison period the brief covers.
2. Which site is being reviewed and how many suspected patches the brief summarizes.
3. The group context that caused options to be matched.
4. Each option’s grade, country, source, fit, and limitations.
5. Whether the option is pinned for the report.

Use clear hierarchy and compact sections so users can compare cards without losing the map context. Keep clickable citations easy to find. Make the review-pending and screening status visible without letting them overpower the content. Do not visually present the grades as a probability, effectiveness rating, or approval badge.

## Prompt to give Perplexity

> I’m redesigning the visual presentation of a Policy screening page for a conservation website. Read the attached “AIForGood Policy Page — Visual Redesign Brief” first. Propose improvements to information hierarchy, layout, card structure, typography, spacing, and responsive behavior. Preserve the current behavior and meaning: baseline/current are land-cover comparison years; the displayed policy options are precomputed, rule-matched screening ideas; grades describe precondition status; only the top three ranked sites are briefed; citations, limitations, SVW review-pending status, and report pinning must remain easy to see. Do not change the underlying calculation, matching rules, policy-case content, or describe the results as legal advice or proven interventions. Give me a concrete visual direction and explain how it improves scanning and comparison.

## Source files for developers

- UI: `web/src/pages/PolicyStep.tsx`
- Option card: `web/src/components/PolicyBox.tsx`
- Shared comparison-year state: `web/src/compare/CompareContext.tsx`
- Pair runner: `pipeline/policy-bank/run_year_pair.py`
- Matching and brief generation: `pipeline/policy-bank/policy_bank.py`
- Rule configuration: `pipeline/policy-bank/policy_config.yaml`
- Curated option bank: `pipeline/policy-bank/policy_cases.yaml`
- Report pin storage: `web/src/report/pins.tsx`
- Runtime pair outputs: `web/public/dev/policy-briefs-*.json` (private runtime data; not a public source-code directory)
