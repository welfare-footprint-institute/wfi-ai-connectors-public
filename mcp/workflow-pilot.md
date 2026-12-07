# One WFI connection, selectable workflows — prototype

This optional extension adds `list_wfi_workflows`, `start_wfi_workflow` and
`read_wfi_workflow_file` to the existing public-reference HTTP service. A user
chooses the workflow for this assessment. The client reads its instructions
through the same connection; no separately installed module skill is implied.
The host still supplies the model, code execution and file tools.

On a general request to use WFI without a named workflow, the client can call
`list_wfi_workflows` and offer the numbered menu so the person can choose by
number or name. The person's own instructions take precedence.
The menu is generated from the configured catalogue, not a separately maintained
list. Listing performs no Canon retrieval and starts no workflow. A specific
workflow request can proceed directly; reopening a saved assessment retains its
saved identity and provenance. Initialization instructions, discovery metadata
and the listing response carry this guidance. Actual model compliance still
needs native testing. After deploying metadata changes, refresh the existing
ChatGPT connection and start a fresh chat; cached descriptors can retain the old
guidance. See [OpenAI's connection testing guide](https://developers.openai.com/plugins/deploy/connect-chatgpt#refresh-metadata).

The operator supplies a deliberately staged catalogue via
`WFI_WORKFLOW_CATALOGUE_GZIP_BASE64`: gzip-compressed, base64 JSON using
`wfi.workflow-catalogue/0.1`. It contains declared workflow metadata and
UTF-8 files with byte counts and SHA-256 digests. Relative keys such as
`knowledge/step_01.md` preserve package structure; absolute, dotted and empty
path segments are rejected, and keys never become server filesystem reads.
For a portfolio, split the encoded value into contiguous environment variables:
the original name, then `_2` through `_8`. Each is bounded to 100,000 characters
(staging uses 60,000); this avoids the operating system's single-variable size
limit. The configuration is limited to 6 MiB decompressed JSON, 32 workflows, 32 files
per workflow and 4 MiB total text. The server validates content identities at
startup; it never discovers filesystem paths, follows package links or runs
these scripts. With committed workflow pins, an absent catalogue stops the
hosted entrypoint; it does not fall back to reference-only tools. Local
reference-only library/test use remains possible. Malformed configuration stops
startup; it does not silently serve other files.

**Every configured workflow file is public** (or limited by the optional
connector token). Stage only material authorized for that exposure. Every file
must match a reviewed release pin in `src/workflow-pins.json`; otherwise the
server does not start. Read responses carry `executable`, `pinned_sha256` and
`release`, and Claude is asked to run a code file only if its SHA-256 equals
the pin. This
repository contains no real workflow text, private Knowledge, paper payloads or
Canon copies. Its tests use invented data. Local packaging/testing is not
permission to publish restricted materials or scientific clearance.

`start_wfi_workflow` selects the latest public Canon once using the existing
assessment service. Reads keep that selection; a new assessment selects again.
Reference selection failures are returned explicitly alongside the workflow,
and block scientific completion. Missing/draft/scaffold references remain
missing/draft/scaffold. Workflow content has a separate digest, checked on every
file read, so an update cannot silently replace an ongoing assessment's workflow.
Files arrive in numbered sections of at most 6,000 UTF-8 bytes with exact
continuation arguments. Reading the final section of one file does not establish
complete workflow or reference coverage.

No paper upload, analysis storage, execution, installation, public directory
submission or scientific approval is implemented. The existing bounded,
process-local Canon selections still disappear on restart. A workflow file hash
does not establish that the assistant followed it, retained complete report
files, generated truthful metadata or reached a valid scientific conclusion.
Native Free-account tests, save/reopen and independent novice onboarding remain
separate acceptance evidence. Directory and workspace restrictions still apply.

Run the longer drafting/save/reopen and boundary tests in authorized workspace
accounts. Keep short personal Free/paid setup checks for actual connection,
workflow choice, instruction/reference access, file capability and persistence.
The source is shared, but model/tool availability, policy and quotas differ;
workspace functionality does not establish personal-plan acceptance. No paid
upgrade is part of this test strategy.


## Verified package downloads

A pinned `start_wfi_workflow` response includes `package_download`: the exact WFI GitHub release ZIP URL, archive SHA-256, independent tagged publication URLs and package root. The descriptor comes from committed release pins, never deployment variables or caller URLs. Use ordinary code/file HTTPS to retrieve real bytes and verify the archive, exact safe membership, every file's size/hash and committed file pins before extracting or executing supplied code. Read the verified package's RUNTIME.md. Missing publication, a mismatch or blocked network stops supplied-code execution; offer the same verified ZIP upload/individual setup instead of automatically transcribing helpers through model text.

For saved-assessment recovery, `list_wfi_workflows` accepts **both** `workflow_id` and `package_version` to resolve an exact retained package without selecting Canon or showing the new-assessment menu. It returns the same pin shape as startup. Unknown versions fail; the current version is never substituted. An empty call still returns the original nine-choice menu. All five tools remain read-only, with no case uploads/storage. Native availability and scientific approval are separate checks.
