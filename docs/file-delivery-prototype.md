# Connector-delivered files and verified guide launch — 14 December 2026

This isolated technical experiment serves only the already public
`wfi-neurophilosopher/0.1.1-pilot.1` release. The original seventeen files, ZIP,
publication and scientific status are unchanged. Production remains separate.
No assessment text or uploads are accepted by the connector.

## Verification design

The operator approved supplying a reviewed publication fingerprint through the
WFI guide's copied launch prompt. The guide maintains its own release record in
reviewed source, separately from the connector. The current user message carries
the exact workflow/package/version/tag/verification URL and original publication
byte count and SHA-256. The client must match every fact and actual publication
bytes before extracting or running any supplied package code. It must then check
the original archive and every member against the authenticated publication AND
committed connector pins, and run the original release verifier before helpers.

The embedded publication remains a transport copy. It is not independent web
retrieval. A fingerprint supplied only by the connector, an assessment file,
previous conversation or memory is insufficient. Without the guide record, the
client still requires independent tagged web retrieval; if neither route works,
it stops. The fixed package-publication fingerprint does not pin or change live
Canon selection. Exact saved-version recovery never starts a new Canon selection.

This is a second-layer, model-followed client check, not a signature, an enforced
execution sandbox or scientific approval. Server startup pins remain the primary
file-integrity control. The guide itself must remain reviewed and controlled;
a compromised guide and connector could defeat this trust separation. Store the
loading receipt outside the package, including trust source and actual checks.

## Native observations

In ordinary Chat on the tested WFI Business browser account:

- Embedded MCP resources materialized actual original files after one normal
  **Allow once** approval. Resource links failed in a separate diagnostic and
  are not adopted.
- The first independent-web-retrieval trial stopped safely: raw GitHub, tagged
  blob page and Contents API were unavailable to that chat. Diagnostic followups
  confirmed original file arrival and all seventeen member fingerprints; that
  trial remains a failure, not an unaided workflow pass.
- A new conversation using the separately supplied guide fingerprint initialized,
  completed all six philosophical stages with ordinary confirmations only, and
  saved the standard assessment using the unchanged original exporter/verifier.
  The actual downloaded archive independently passes that exact package's
  checker. Scientific review remains required.
- A separate fresh conversation with a one-character-wrong guide fingerprint
  rejected initialization before supplied-code execution or workflow stages.
  This is a native observed response, not an independent interpreter replay.

A second fresh ordinary Chat recovered the untouched saved archive from one copied
guide prompt and one normal attachment approval. The downloaded report, JSON and
all six stage files independently match the saved originals byte for byte. No
technical correction or setup-file upload was needed.

The private workbench retains conversation locators, the diagnostic receipt and
full saving/reopening evidence. One account's result does not establish personal
Free/paid, desktop, other tools or other-provider compatibility. Promotion to production and wider account/workflow testing remain separate.

## Reproduce the inputs and checks

The generated `src/file-delivery-workflow-assets.json` is derived from the exact
public release. Do not separately maintain its workflow text. Regenerate from a
verified asset directory and compare the result:

```sh
python3 scripts/build-file-delivery-prototype.py --assets /path/to/verified-release-assets --output /tmp/generated-prototype.json
npm run typecheck
npm test
npm run build
node scripts/check-file-delivery-probe.mjs
```

The builder reuses the established release verifier. Startup also checks committed
pins, original publication fingerprint, all file bytes and model-facing metadata.
Changed inputs fail startup even if local metadata is recomputed. Exact-checker
lookup refuses unknown/mismatched IDs or versions without selecting Canon.

## Deployment boundary

`Dockerfile.file-delivery` runs experimental server 0.0.3. The normal Dockerfile,
entry point, five production tools and published packages are unchanged. Stage
only public source/build inputs; never upload the workbench, history, credentials
or dependency symlink. The separate service uses WFI's existing Railway project
and deployment login. No new key, token, DNS or account network setting is needed.

Logs contain time and an allowlisted tool name only: no prompts, arguments,
assessment content or supplied filenames. Selections remain process-local with
existing expiry. No public compatibility or scientific approval is implied.
