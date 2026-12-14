# Connector-delivered file prototype — 14 December 2026

This is an isolated technical experiment, not the production connector or a
completed ordinary-Chat workflow. It serves only the already public
`wfi-neurophilosopher/0.1.1-pilot.1` release. The original seventeen files, ZIP,
publication and scientific status are unchanged. No assessment text is accepted.

## Native result

In ordinary Chat on the tested WFI Business browser account:

- Standard MCP embedded resources produced a normal file-materialization
  approval. After **Allow once**, the synthetic ZIP/text files were available
  locally with matching hashes, without Work, Python HTTPS or manual uploads.
- Resource links did not materialize local files in the separate diagnostic,
  despite approval. Do not describe that route as working.
- The actual 40,750-byte Neurophilosopher ZIP and 3,835-byte publication arrived
  as embedded attachments. A downloaded native diagnostic receipt verifies all
  seventeen members, 104,034 uncompressed bytes, safe paths and exact fingerprints.
  Those receipt fingerprints were independently compared with the released files.
- The publication attachment is explicitly a **transport copy**, not independent
  retrieval. Ordinary Chat's web tool could not retrieve the independent record
  through raw GitHub, the same tagged GitHub blob page or GitHub Contents API.
  The client therefore stopped before extraction or supplied-code execution.
  Full philosophical drafting, standard saving and fresh-chat reopening are
  **blocked, not passed**. No verification requirement was waived.

Private conversation locators and the downloaded receipt are retained in WFI's
private workbench, not added to this public repository. This single-account result
does not establish Free/paid, desktop or other-provider compatibility.

## Reproduce the inputs and checks

The generated `src/file-delivery-workflow-assets.json` is derived from the exact
public release. Do not maintain its copied workflow text separately. To compare
a regeneration from a verified asset directory:

```sh
python3 scripts/build-file-delivery-prototype.py --assets /path/to/verified-release-assets --output /tmp/generated-prototype.json
npm run typecheck
npm test
npm run build
node scripts/check-file-delivery-probe.mjs
```

The builder reuses the existing release verifier. Runtime startup additionally
checks the archive against committed pins, the original publication fingerprint,
all file bytes and identities, and model-facing metadata. A changed publication,
ZIP or instruction fails startup even if local metadata is recomputed.

The adapter exposes the original new-assessment/exact-checker/file-inspection
operations plus the two existing read-only reference tools and a synthetic
diagnostic. Exact checker lookup never selects Canon or substitutes another
version. The experimental transport instructions replace only HTTPS delivery;
all independent-publication and pre-execution checks remain required.

## Deployment boundary

`Dockerfile.file-delivery` runs the experimental entry point. The normal Dockerfile,
entry point, five production tools and published packages are unchanged. Stage
only public source/build inputs; never upload the workbench, history, credentials
or local dependency symlink. The temporary service is in WFI's existing Railway
project and uses the existing deployment login. No new key, token, DNS setting,
account network permission or production-service change is required.

Diagnostic logs contain time and an allowlisted tool name only. No prompts,
arguments, paper content or supplied filenames are logged. Selections remain
process-local with the existing expiry behavior. The endpoint is not advertised
as a public support route or a scientifically approved tool.

## Pending verification choice

The current independent-retrieval gate remains closed. One proposed next test is
a separately supplied, reviewed publication fingerprint in the WFI guide's launch
prompt, so users would not handle hashes or files themselves. That changes how
the independent trust anchor is supplied and awaits the operator's choice. It is
not implemented or claimed as accepted here. Do not silently downgrade verification,
substitute a helper or move paper/export processing onto this read-only server.
