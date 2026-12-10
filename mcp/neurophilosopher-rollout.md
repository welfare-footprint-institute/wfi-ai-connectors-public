# Neurophilosopher — prepared reconstructed pilot

WFI requested Neurophilosopher as an additional workflow in the existing connector. The original GPT instructions and Knowledge files have not been recovered. Its new six-stage conceptual workflow is explicitly reconstructed from WFI's public article/description and an observed starter; scientific approval and native-product validation are not established.

This change prepares `workflow-pilot-2026-12-10.1` with **one** additional package, `wfi-neurophilosopher/0.1.0-pilot.1`. It does not publish assets, change active source pins, change the production Docker publication, deploy or change the Claude workspace. The nine existing packages retain their original publication/byte identities. `releases/workflow-pilot-2026-12-10.1.pins.json` is the proposed complete ten-tool activation pin list, retaining all five exact versions per existing tool.

## Why multiple active publications

A newly added workflow need not force a new version of all other packages. `build-pilot-catalogue.py` accepts repeated `--manifest`; each exact publication is fetched and verified independently, duplicates across publications fail, and their union must cover the complete pinned tool inventory. Retained publications may be subsets of the full pin inventory, but every published workflow/version/file still needs its exact reviewed pin. This does not allow an unpinned workflow or a silently omitted active tool.

The readiness probe accepts repeated `--active` for the same reason. It checks each workflow against its own publication, the entire live menu and all requested retained checkers without starting any Canon selection.

## Review, publish, activate

1. Complete protected-main review and merge of this PR and its prerequisite stack. Never deploy from a feature branch to evade a required review.
2. Publish the proposed immutable tag at the reviewed commit with the exact staged ZIP, identical Skill alias, manifest and checksums. The manifest committed under the tag and release asset must be identical. Run `verify-published-releases.py` using the proposed ten-tool pin list. Publication has not occurred merely because offline checks pass.
3. In a reviewed activation change, replace the active source pins with the prepared list, add the new manifest alongside the current nine-tool manifest in the Docker catalogue build and CI, and require ten active workflows plus all 46 retained exact checkers in the actual production-image check. Do not replace the old nine-tool manifest with the one-workflow manifest.
4. Deploy reviewed main using the existing controlled route. Verify health, the full numbered ten-workflow menu, all exact identities/checkers and loading gates. Use repeated `--active` flags for the current nine-tool publication and this new publication. Then test actual native loading, complete stage retention, saving and untouched-original reopening; local package checks are not native acceptance.
5. Activate and deploy the corresponding guide lock only after the connector offers Neurophilosopher. Retain the reconstruction notice, a concrete example and the single connector as the primary route. Test the new link/downloads and regression-check the nine older links. No new endpoint or login is introduced.

Publication and deployment depend on required GitHub approvals. Source/scientific acceptance remains separate; no scientific sign-off is implied by a pilot distribution label.
