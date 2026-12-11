# Neurophilosopher connector activation — 11 December 2026

## Reviewed source and publication

WFI's administrator changed main to require a pull request and successful `test`, with no separate approving review. Verified the effective rules, then merged #11, retargeted/merged #12 and #13, and retargeted/merged #14 into main in order using merge commits. No feature-branch merge or rule bypass was used. The four main integration runs passed. Final preparation main: `a8a13a6244c7f5edc283cf4681eb38acd0200154`.

Published immutable prereleases from that passing reviewed main commit:

- `workflow-pilot-2026-12-09.1`: nine-tool distribution-clearance correction, 20 assets and 164 fingerprinted workflow files.
- `workflow-pilot-2026-12-10.2`: owner-v32 Neurophilosopher, four assets and 17 fingerprinted files. ZIP 40,750 bytes; SHA-256 `33b0ff5c15400044f8e1cf3091cf9a16795cea28eab293a0ae7d9f747ea4c4b8`.

Downloaded every actual release asset and independent tagged-source manifest, checked exact membership/bytes/hashes/Skill aliases/checksums, and matched reviewed pins. Both publications pass `verify-published-releases.py`. Local Python required the operating system CA bundle (`SSL_CERT_FILE=/etc/ssl/cert.pem`); certificate verification stayed enabled. No historical release or tag was rewritten. The superseded `.10.1` reconstruction remains unpublished.

## Activation scope

Copy the reviewed `.10.2` ten-tool pin list into the active source pins. Bake two independently verified active publications into the image: the unchanged current nine-tool `.7.3` publication and the new `.10.2` Neurophilosopher. Retain all 46 exact checkers, including the actually published `.9.1` correction, and verify all six current/retained publications in CI. The nine default workflows retain their existing `.7.3` package bytes and identities.

The production Docker-image check requires ten active workflows, 46 exact checkers, the pre-execution loading gates and rejection of catalogue-variable overrides. Mandatory build tests remain in the Dockerfile. No new server tool, sign-in, paper upload or scientific approval is introduced. Pending scientific-source review remains recorded; original v32 migration does not require fresh scientific clearance.

The website's source, lock, setup texts, download aliases and deployment remain unchanged. No Claude organisation settings are changed. Permanent Railway GitHub-source integration is separate; controlled deployment uses the existing WFI-owned connector service and approved main source after required CI.

## Deployment and acceptance

Activation PR CI, independent review, merge, controlled deployment and actual public-route/native acceptance are recorded as completed only when observed. A passing local catalogue or published ZIP alone is not a live workflow. Before deployment, preserve the previous healthy deployment/configuration for rollback, inspect and remove only obsolete workflow-catalogue override variables without logging their values, and retain the existing public origin and service identity. Do not deploy from an unmerged feature branch.

After deployment verify health/version, five tools, the complete ten-choice menu, every current/retained package identity/checker and actual publication downloads. Then perform fresh ordinary ChatGPT/Claude loading and owner-v32 progression, saving and untouched-original recovery. Scientific validation remains separate. Current record is activation preparation; it does not yet claim these live checks passed.
