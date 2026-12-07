# Pilot releases and controlled handoff

## Claude-readable verification candidate — 7 December

The baseline and `.1` prereleases are now published, and the temporary Railway
pilot runs reviewed main `4aa3f3f` with the `.1` catalogue. They remain unchanged.
The paired workbench PR #96 records that rollout and adds the `.2` candidate.

`workflow-pilot-2026-12-07.2` changes delivery verification only: its independent
`verification_url` is this repository's committed full manifest at the exact
release tag. Packages request a compact factual projection for their selected
workflow (complete filenames/byte counts/hashes), since Claude's web tool blocks
GitHub release-download assets and summarizes large documents. They verify every
received workflow file against the extracted public facts and compiled pins;
missing/mismatched facts still stop execution. No manifest raw-byte hash is
claimed for model-extracted JSON. Scientific content and latest-Canon selection
are unchanged; the fact source is not the connector or testing website.

The full manifest and ZIP/Skill assets remain the same publication model. The
publication checker additionally downloads `verification_url` and requires its
bytes to equal the committed full manifest/release asset. Metadata checks reject
another repository, `main`, another tag or a query-suffixed source. Publish the
new tag/assets only after review, then verify both independent URLs before
source deployment. Existing baseline/`.1` pin records remain byte-identical;
`.2` is the third accepted version for each workflow. Previous published files
are never rewritten. Native Claude saving/reopening remains pending until the
new candidate is actually deployed and tested. Hosting remains the temporary
personal Railway; protected-main/deployment governance is not established by
this change.

## Historical preparation before publication

This branch prepares safeguards and release fingerprints. It does **not** make
the proposed tags/assets exist, change branch rules, deploy, migrate hosting or
enable a Claude workspace connection. No sign-in is required by default; leave
`WFI_CONNECTOR_TOKENS` unset for public use.

## Release identities

- `workflow-pilot-baseline-2026-12-04.1`: exact nine earlier tested archives,
  155 workflow files. Old `-private` version strings are retained as historical
  identities; bytes are not silently renamed.
- `workflow-pilot-2026-12-07.1`: nine new pilot packages, 164 workflow files.
  Module I is 0.1.13-pilot.1; the first four portfolio tools are 0.1.4-pilot.1;
  the preserved four are 0.1.2-pilot.1. IDs and scientific scope are unchanged.

Each release has nine ZIPs, nine byte-identical `.skill` aliases, the public
`workflow-release-manifest.json`, and `SHA256SUMS`. Only these 20 explicit assets
belong in each release. Do not upload a workbench checkout, its history, raw
preservation material, Canon repository or assessment outputs.

`src/workflow-pins.json` accepts both exact versions during a controlled switch.
It pins names/descriptions, complete workflow membership, package identity and
every file (including instructions and release metadata). `start.files` retains
its old bytes/sha256-only shape; additive `file_pins` supplies code/release pins.
The compiled pins refuse changed variables, including a changed description or
an unset catalogue. They do not prevent an administrator from replacing the
server/validation itself: protected review, deployment IAM and accountable
administrators remain part of the trust boundary.

## Review and publish before deployment

1. Review the connector PR and companion package-source PR. Rebuild the package
   assets from the reviewed package source; compare them with the committed
   manifests/pins using `scripts/verify-pilot-release.py --manifest <manifest>
   --assets <explicit-asset-folder>`. Do this for both releases. The baseline
   must match the earlier tested archive bytes, not a reconstruction from memory.
2. After approval, an authorized release operator creates the two GitHub
   **prereleases** in this repository, with the tags above targeting the reviewed
   connector main revision. Upload only the matching 20 assets per tag. Protect
   tags/releases from replacement; a tag's name alone is not integrity proof.
3. Run `release-readiness` on protected `main`. It downloads the public assets
   and verifies the actual manifests, ZIP members, aliases and checksums. Missing
   assets fail. Normal CI validates prepared metadata and tests; that alone does
   not prove publication. This workflow performs no deployment.
4. Configure the eventual WFI-controlled deployment to require reviewed main,
   passing CI **and** successful published-asset verification for that revision.
   Use a narrowly scoped deployment identity, not a personal upload token or a
   runtime account with deployment privileges. No hosting provider is selected
   by this branch. Existing Railway services remain unchanged meanwhile.
5. Deploy pins accepting both releases with the old catalogue still selected;
   then switch to the new identity-checked catalogue. Retest both products' menu,
   loading, independent published-hash lookup, saving and reopening. Refresh
   existing connection metadata when changed. Keep old saved bundles/checkers;
   the four-version pin allowance does not implement old-checker discovery.
6. Only after this handoff should the Claude Owner add/enable the connection.
   This task makes no Claude organization, SSO or domain-verification changes.

## Hosting and operational facts still to establish

The current connector and testing website use Moritz's personal Railway pilot.
The full project membership/token inventory has not been audited. Google Cloud
is a proposed replacement, not a completed migration: confirm the WFI project,
billing owner, operator identities and permissions, state lifecycle, DNS owner,
logs/retention and rollback procedure before deployment. Cloud Run's instance
scaling must not silently lose or change assessment-scoped source selections.

Keep the existing researcher setup website and backup downloads. The small `/`
information page here is not a replacement for that website. Pick the public
host/routing only after hosting is decided; use valid HTTPS and keep certificate
verification enabled. Do not adopt provider-specific DNS instructions or logging
retention claims without checking the actual chosen service.

Application logs allow only timestamp, event, known tool/protocol names and a
generic marker for unknown names; no arguments/content or caller identifiers.
Infrastructure request logs have separate controls and must be documented. Idle
selections expire on start/read, with explicit loss rather than new sources;
bounded capacity and expiry do not promise immunity from deliberate exhaustion.
Optional shared-token configuration is an emergency control, not the public
default. No scientific approval or new native/account compatibility is implied.
