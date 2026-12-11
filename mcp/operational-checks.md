# Connector operational follow-through — 10 December 2026

This change is prepared on top of #12, after #11's loading/source-build safeguards. It does not publish workflow assets, change their fingerprints, deploy, alter authentication or edit the website/guide. A different eligible GitHub user still has to approve the protected-main releases.

## Capacity and expiry fixes

A deterministic 64-start burst against a four-selection fixture previously issued 64 upstream commit lookups before rejecting 60 starts. Admission now reserves a slot before fetching, so the same burst makes only four lookups. Every failed attempt releases its reservation; existing selections remain unchanged and no older source is substituted. Public HTTP transport also retains its existing 16-request limit.

Previously, an indexed but out-of-range section read or a failed source fetch refreshed the selection's idle lifetime. Those unsuccessful reads no longer keep an abandoned selection alive. Failure remains failure for that selection, with no silent retry/reselection. Fake-clock regression tests reproduce the earlier failures and verify expiry now frees capacity.

## Read-only deployment probe

After `npm ci --ignore-scripts --no-audit --no-fund` and `npm run build`, run:

```sh
node scripts/check-connector.mjs \
  --origin https://module-i-reference-pilot-production.up.railway.app \
  --active releases/workflow-pilot-2026-12-07.3.json \
  --retained releases/workflow-pilot-baseline-2026-12-04.1.json \
  --retained releases/workflow-pilot-2026-12-07.1.json \
  --retained releases/workflow-pilot-2026-12-07.2.json \
  --expected-version 0.3.2
```

Use the reviewed manifests for the actual active and published retained releases. Do not include an unpublished candidate. The probe checks health flags, five tools, the complete expected workflow menu, exact current identities, retained checker identities/file pins and the early loading-gate descriptor. It starts no workflow or Canon selection, accepts no paper, downloads/runs no workflow code and prints no source content. Failures produce a non-zero exit; there is no gate-skip option. A passing descriptor check is not proof that an AI product obeyed the instructions.

The live 10 December baseline is still HTTP 0.3.1: nine workflows and all 36 exact checker records are available. The probe found 84 passing checks and 37 expected failures: the deployment version and the 36 missing early loading-gate descriptors. There were no unexpected identity/file-pin failures and no new assessments were started. Re-run after the reviewed deployment; do not describe the existing live service as passing the new release checks.

## Promotion and recovery

1. Retain the successful final-head tests/typecheck/build, publication/image checks and required human GitHub approvals. Merge #11, retarget/approve/merge #12, then retarget this dependent PR to `main` for its required review/checks. Do not merge a dependent PR into a feature branch to evade main protection.
2. Record the current successful Railway deployment/image and exact source/publication identities before changing the service. Keep the existing endpoint and published/checker assets. Activate the reviewed source-built image through the agreed main/CI path once its administrator prerequisites are available.
3. Keep the previous healthy deployment until the candidate health/startup checks pass. Use the read-only probe and independent public-asset verifier after deployment. A changed pin, missing baked catalogue or variable override must refuse candidate startup; it must not replace the preceding healthy image.
4. If recovery is needed, use Railway's previous healthy deployment/restore controls for that recorded image/source. Check health, menu, published downloads and exact retained checkers again. Rehearse this provider operation on an isolated environment before calling production rollback verified; this change does not perform a disruptive live rollback drill.
5. A restart loses process-local reference handles. Existing saved ZIPs and exact checker identities survive. Tell an ongoing user that the old selection was lost, keep their saved work and source provenance, and never silently swap the assessment to newer Canon. Native recovery tests must use an actual saved original in a fresh chat.

An uptime/alert destination and frequency are not configured here. The explicit/manual probe is ready for an approved monitoring runner; no recurring job, new public issue notifier, inbox forwarding, purchase or retention commitment is created.

## Remaining acceptance

- Refresh product tool metadata after deployment and inspect a fresh native loading trace before first extraction/code execution, in ChatGPT and Claude. Keep the early-gate check separate from file-saving success.
- Run a compact fictional start/save/fresh-reopen case for every current package, retaining original bytes and version-bound outcomes. Account installation/access checks can be short; they do not establish all-tier equivalence. WFI Claude owner provisioning and unaided researcher onboarding remain separate.
- Actual Canon pre-publication integration is outside this read-only connector: both Canon repositories are read-only to the current account and no publishing workflow was found there. A WFI maintainer must identify and guard the real publication path. The existing impact helper and its tests are not an installed publication safeguard.

Neurophilosopher is being prepared privately from documented public behaviour because its original instructions/Knowledge have not been recovered. It is not silently added to these nine published workflows or to the current manifest. Wladimir's page/guide hold is respected.
