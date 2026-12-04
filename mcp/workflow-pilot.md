# One WFI connection, selectable workflows — prototype

This optional extension adds `list_wfi_workflows`, `start_wfi_workflow` and
`read_wfi_workflow_file` to the existing public-reference HTTP service. A user
chooses the workflow for this assessment. The client reads its instructions
through the same connection; no separately installed module skill is implied.
The host still supplies the model, code execution and file tools.

On a bare WFI invocation or a general request to get started, the client must
call `list_wfi_workflows` first and show every returned tool as a numbered menu
with names and descriptions, then ask the person to choose by number or name.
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
these scripts. No configured catalogue means the original reference tools only.
Malformed configuration stops startup; it does not silently serve other files.

**Every configured workflow file is readable without authentication.** Stage
only material the operator has explicitly authorized for that exposure. This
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
