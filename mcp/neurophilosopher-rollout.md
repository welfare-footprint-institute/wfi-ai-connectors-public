# Neurophilosopher — prepared owner-v32 public pilot

**11 December activation follow-through:** #11–#14 are merged into main and both reviewed asset sets are now published and verified. The preparation account below is historical; see [the connector-only activation record](neurophilosopher-activation-2026-12-11.md) for active pins, deployment and acceptance status. Website changes remain excluded.

WFI supplied the exact original version-32 instructions and confirmed there are no Knowledge files. The operator authorised migration of that existing published workflow without requiring a new scientific clearance as a launch prerequisite. The scientific source text is preserved, with platform introduction/feedback adaptations and the owner-confirmed Panksepp spelling correction. Its robustness claim remains identified as a claim pending review; distribution is not scientific approval.

This change prepares `workflow-pilot-2026-12-10.2` with **one** additional package, `wfi-neurophilosopher/0.1.1-pilot.1`. Its manifest and complete proposed ten-tool pin list are in `releases/workflow-pilot-2026-12-10.2.json` and `.pins.json`. Every instruction/helper and the exact archival text are pinned. The archival file uses a `.md` name within the existing transport allowlist; the original UTF-8 bytes are unchanged.

The source-backed private candidate completed assisted six-step, full saving and fresh exact recovery tests in WFI ChatGPT Business and Claude Personal Free. That does not establish native public-connector loading of this new release. Exporter code is unchanged; loading uses the existing independently pinned publication protocol.

The earlier `.10.1` reconstructed release files remain preparation history only. Do not publish or activate that reconstruction as v32. The new proposed pin list retains all 45 existing/prepared nine-tool checkers and adds only the source-backed Neurophilosopher checker. It does not expose the unissued reconstructed checker or silently relabel private-candidate assessments. Active pins, Docker's nine-tool publication, website files, Railway settings and Claude settings are unchanged. No assets are published or deployed by this PR.

## Why multiple active publications

A newly added workflow need not force a new version of all other packages. `build-pilot-catalogue.py` accepts repeated `--manifest`; each exact publication is fetched and verified independently, duplicates across publications fail, and their union must cover the complete pinned tool inventory. Retained publications may be subsets of the full pin inventory, but every published workflow/version/file still needs its exact reviewed pin. This does not allow an unpinned workflow or a silently omitted active tool.

The readiness probe accepts repeated `--active` for the same reason. It checks each workflow against its own publication, the entire live menu and all requested retained checkers without starting any Canon selection.

## Review, publish, activate

1. Complete protected-main review and merge of this PR and its prerequisite stack. Never deploy from a feature branch to evade a required review.
2. Rebuild reviewed workbench sources with `scripts/prepare_neurophilosopher_source_release.py`. Compare the staged ZIP, identical Skill alias, manifest, every file pin and checksums with this reviewed manifest. Publish the exact tag at a reviewed main commit containing the manifest. The tagged source and release asset must be identical. Run `verify-published-releases.py` using the new ten-tool pin list. Staging is not publication; do not overwrite old releases.
3. In a reviewed activation change, replace the active source pins with the prepared list, add the new manifest alongside the current nine-tool manifest in the Docker catalogue build and CI, and require ten active workflows plus all 46 retained exact checkers in the actual production-image check. Do not replace the old nine-tool manifest with the one-workflow manifest.
4. Deploy reviewed main using the existing controlled route. Verify health, the full numbered ten-workflow menu, all exact identities/checkers and loading gates. Use repeated `--active` flags for the current nine-tool publication and this new publication. Then test actual native loading, complete stage retention, saving and untouched-original reopening; local package checks are not native acceptance.
5. Leave the website unchanged for this task. A later authorised guide update may add Neurophilosopher only after the connector offers it. Main-site/guide timing remains coordinated separately.

Publication and deployment depend on required GitHub approvals. Scientific source-claim review remains pending and is not a new clearance gate for this existing-workflow migration. No scientific sign-off is implied by a pilot distribution label. The pending nine-tool clearance-correction release must also be actually published and verified before exposing its retained checkers.
