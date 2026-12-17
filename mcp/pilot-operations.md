# WFI workflows pilot operations

Updated 8 December 2026. **Current live:** WFI-owned Railway Pro project, HTTP 0.3.1, published `.3` packages. **Prepared change:** HTTP 0.3.2, complete early client-loading gate and a build-verified catalogue. The change is not live until review, merge, Railway source connection and post-deploy checks are complete.

## Ownership and endpoints

Prepared 9 December: `releases/workflow-pilot-2026-12-09.1.json` and the fifth pin per workflow describe the distribution-metadata correction. Only Module I and AffectMap gain public-pilot distribution permission; scientific approval remains false. All nine archives change because their shared helper/publication identity changes. The current image deliberately still fetches `.3`: do not point builds at the new manifest before its exact reviewed assets are published and verified. All four prior releases/checkers remain accepted; retention overflow now fails instead of silently evicting an older release. Publication requires a reviewed main merge, then an immutable tag and the exact ZIP/alias/manifest/checksum assets, followed by a separately reviewed activation/default-catalogue change. No new assets are published by this PR.

| Item | Observed value |
|---|---|
| Railway workspace | Welfare Footprint Institute — Pro |
| Project | `wfi-reference-access-pilot` (`b17069d5-e9e8-49b7-a8b3-1c9e293ee671`) |
| Connector | `https://module-i-reference-pilot-production.up.railway.app/mcp` |
| Separate setup website | `https://reference-test-production.up.railway.app/` |
| Connector source | `welfare-footprint-institute/wfi-ai-connectors-public`, `main` |
| Website source | Private `welfare-footprint-institute/wfi-custom-gpt-workbench`, `main` |
| Observed workspace Admins | Wladimir J. Alonso; Moritz Bormann |

Both Admins can deploy and edit variables; no other direct project members were listed at the transfer. Other account integrations/credentials are not exhaustively audited. Former personal-account project access is denied. The temporary production token was revoked and its local file deleted. No persistent CLI deployment token is required by the selected GitHub integration.

The older synthetic reference diagnostic remains in the project; do not modify it as part of these two service changes. Domain branding/DNS is deferred; preserve both URLs.

## Reviewed deployment path

**Before any production reliability fix**, apply the [side-by-side testing requirement](../docs/reliability-testing.md). The release owner checks the reviewed evidence before a manual deployment or a merge that deploys. Missing evidence means hold.

1. As checked on 17 December 2026, both protected main branches require a pull request, block force pushes and deletion, and require a passing check (`test` for the connector and `pilot-site` for the workbench). Neither requires a separate GitHub approval. The release evidence review is a distinct operational requirement.
2. Make only the two named repositories available to the Railway GitHub App. The WFI account's Connect Repo picker currently offers Configure GitHub App/no repositories; this prerequisite is not yet resolved.
3. Connect each existing service to its repository's **main**, root `/`, default root `Dockerfile`. Enable **Wait for CI**; disable PR environments and branch deployments for these production services. Keep existing service IDs/domains. Do not select an unmerged feature branch to deploy a fix.
4. Require the complete CI workflow on every main push, without cancellation/path-filter exceptions. Both source images perform mandatory build verification too. Railway Wait for CI alone is not universal enforcement: skipped/neutral checks and some cancelled runs do not block it. See [Railway's documented behavior](https://docs.railway.com/deployments/github-autodeploys).
5. Connector healthcheck `/healthz`; website `/`; port 8080. Remove custom build/start overrides and any `WFI_WORKFLOW_CATALOGUE*` variables before switching the connector. Do not introduce a deployment key or enable skipped-build behavior as an alternative to checks.
6. Record the deployed GitHub commit, successful checks, image/deployment IDs and endpoint tests before declaring promotion complete. A failed build/start must leave the preceding healthy deployment in service.

Railway's UI says Config as Code is deprecated and services that never used it cannot newly opt in. These builds therefore use root Dockerfiles and explicit Railway service settings, not a new `railway.json` dependency.

Repository rules govern source merges; Railway Admins remain trusted and can change source/configuration or replace an image. This Pro-workspace setup is not a claim that Admin bypass is technically impossible. Do not remove trusted owner access or purchase Enterprise controls as part of this change.

## Build and runtime controls

The connector Docker build runs typecheck, all tests and publication tests, downloads the exact `.3` public release through `scripts/build-pilot-catalogue.py`, and verifies public assets against committed manifests/pins. It writes the resulting data to the static `deployment-catalogue.json` module before compilation. The repository placeholder is `null`; production refuses a null/missing build asset. The resulting image rejects runtime catalogue variables instead of allowing an older pinned release to be selected by a variable edit. No server tool gains filesystem or shell access.

CI also checks every retained public release and builds the source image. All four existing release/checker sets remain accepted (baseline, `.1`, `.2`, `.3`); none is removed or relabelled. Package bytes, scientific sources and live-Canon policy are unchanged.

The website source build downloads only release-locked public ZIPs, verifies manifest/archive fingerprints and skill aliases, and retains the matching setup texts. Its Docker context has an explicit public-input allowlist with a real Docker negative-canary audit. Its final image contains only the staged public site, packages and synthetic diagnostics: no private GPT source trees, Canon repositories, assessments, Git history or credentials.

## Client loading

The same `package_download.verification_gate` is supplied for new assessments and exact-version recovery **before** a client needs to read local RUNTIME.md. It requires in-memory inspection and all archive/member/file-pin assertions before any package write, no preliminary unzip, a checked exclusive install before import, and selected-workflow facts only in model context. It supplies instructions, not an executable bootstrap that verifies itself.

Server startup enforces compiled workflow pins. The client gate is model guidance, not server enforcement inside Claude/ChatGPT. A descriptor delivery test cannot prove a client obeyed it; inspect a fresh native loading trace after deployment before claiming strict loading compliance. Earlier `.3` Module I saving/recovery acceptance remains version-bound and retains its procedure deviations.

## Runtime settings, availability and logs

Keep no-sign-in access and the five read-only tools. Preserve the existing public origin or use Railway's public domain. Optional `WFI_CONNECTOR_TOKENS` can restrict MCP only if separately approved; none is enabled for this public pilot. Never print tokens or variable values in diagnostics.

Reference selections are process-local, bounded to 32 and idle-expiring (default eight hours). Deployment/restart loses handles; report a lost selection rather than silently selecting newer Canon for an ongoing assessment.

Application audit events contain timestamp/event and a known tool name or protocol method name; unknown names are replaced by a fixed label. Startup also records version, public origin and capability flags. No tool arguments, paper/source/workflow text, tokens or caller IPs are logged. Provider edge logging is separate and must not be described as disabled or given an unverified retention guarantee. Scientific approval and paper uploads remain false.

## Post-deploy acceptance

- Health shows HTTP 0.3.2, pinned workflows, no authentication, no paper upload/scientific approval.
- Five tools; nine-choice menu; all nine unchanged default ZIP/file identities; every retained exact-version checker lookup (five per tool after the prepared metadata correction); no Canon request during recovery lookup.
- A changed/missing baked workflow file or runtime catalogue override fails startup.
- Native fresh Module I start/recovery sees the early gate and performs all checks before first extraction/write; only selected publication facts enter context.
- Website updated Claude Free outcome is visible, all 18 download aliases/setup files match the retained release, hidden paths return 404.
