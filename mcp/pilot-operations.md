# WFI workflows connector — proposed Railway operations

**Not the current deployment configuration.** This is the supplied Railway
reference runbook, retained for context. Hosting is undecided; Google Cloud is
proposed. The actual prepared releases, review/publication order, compatibility
and remaining owner actions are in [release review](release-review.md). URLs
below are proposed, not live or verified. Do not copy its retention/DNS claims
into an operational handoff without checking the selected provider.


The connector serves WFI's published workflow instructions and the public Canon.
No sign-in is needed. The controls that matter are that a deploy or a variable edit
cannot silently change what Claude reads or runs, and that only reviewed code is
deployed. This page is the operator runbook. Never paste secrets into chat, issues,
PRs or this repository.

| | |
|---|---|
| Information page | `https://mcp.welfarefootprint.org/` |
| Connector URL (what WFI owners add in Claude) | `https://mcp.welfarefootprint.org/mcp` |
| Source | `welfare-footprint-institute/wfi-ai-connectors-public`, branch `main` |

The information page and the connector are served by the same service on the same
host. Once `WFI_PUBLIC_ORIGIN` is set, requests to the old `*.up.railway.app` host
get 403.

## 1. Railway variables

| Variable | Value | Notes |
|---|---|---|
| `WFI_PUBLIC_ORIGIN` | `https://mcp.welfarefootprint.org` | Set once the custom domain is verified. |
| `WFI_WORKFLOW_CATALOGUE_GZIP_BASE64` (+ `_2` … `_8`) | the staged catalogue | Must match `src/workflow-pins.json` (section 4). |
| `WFI_CONNECTOR_TOKENS` | optional: one or two tokens, comma-separated | Secret: seal it. See section 5. |
| `WFI_SELECTION_IDLE_HOURS` | optional, default 8 | Reference selections unused this long are released. |

## 2. Custom domain and DNS

1. Railway → the service → Settings → Networking → **Custom Domain** →
   `mcp.welfarefootprint.org` (target port 8080).
2. Railway then shows two records for this domain. Add both, exactly as shown, at the
   DNS host for welfarefootprint.org:
   - **CNAME** `mcp` → the target Railway shows (of the form `<random>.up.railway.app`).
   - **TXT** at the name Railway shows, with the value Railway shows (ownership check).
     Railway does not verify the domain with the CNAME alone.
3. If the DNS host is Cloudflare, use DNS-only (grey cloud), or SSL/TLS **Full**
   (not Full (strict)).
4. When Railway shows the domain as verified and has issued the certificate, set
   `WFI_PUBLIC_ORIGIN` and redeploy.

This is separate from the `anthropic-domain-verification-…` TXT record at the root
of welfarefootprint.org, which is for Claude's own domain verification.

## 3. Deploys and who controls them

Two things can change what members get: a code deploy and an edit to the Railway
variables (the workflow catalogue lives there). Both need named, minimal access.

- **GitHub (repository admin):** protect `main` with a ruleset: require a pull
  request with at least one approving review, require the `ci / test` status check,
  block force pushes and deletion, and do not allow bypass. Protect `v*` tags.
- **Railway (project admin):** source = this repository; trigger branch = `main`;
  enable **Wait for CI** (holds each deploy until `.github/workflows/ci.yml`
  passes); no PR environments for this service. Stop CLI uploads (`railway up`) by
  removing project tokens and access that existed only for them. Railway's GitHub
  autodeploy works per branch and has no tag-only trigger, so protected `main` is
  the release gate. Tag each deployed commit `vX.Y.Z`.
- **Build:** the root `Dockerfile` compiles from source, including
  `src/workflow-pins.json`. Nothing is uploaded from a laptop.

Record, for each Railway service involved (the connector and, if separate, the
information or setup page), who owns the project and who can deploy or edit
variables:

| Service | Railway workspace / owner | People who can deploy | People who can edit variables |
|---|---|---|---|
| Connector | | | |
| Info / setup page (if separate) | | | |

If the project is not in a WFI-owned Railway workspace, transfer it there and give
operators the narrowest role that lets them deploy and read logs.

## 4. Workflow pins (changing workflow files)

Every workflow file the connector serves, instructions and code alike, must match a
hash in `src/workflow-pins.json`. Text is pinned too, because instruction text can
tell Claude to write and run code. The pins file is compiled into the build, so
changing what Claude reads or runs needs a reviewed PR. An edit to the Railway
catalogue alone cannot do it: the server refuses to start.

To publish a new workflow release:

1. Tag the package release in its own repository and note the tag URL.
2. Generate pins that accept both the current and the new release:
   ```
   npm run pins -- --catalogue new-catalogue.json \
     --release module-i=<tag URL> --keep src/workflow-pins.json > pins.tmp && mv pins.tmp src/workflow-pins.json
   ```
   Write to a temporary file first: redirecting straight onto `src/workflow-pins.json`
   would empty it before it is read. Each workflow keeps at most four accepted releases.
3. Open a PR. Reviewers compare the hashes with the tagged release. Merge; Railway deploys.
4. Switch the Railway catalogue variable to the new catalogue (this redeploys).
5. Later, a PR removes the old release from the pins.

**Historical reference-branch setup (superseded):** the supplied branch started with empty pins.
The current branch already contains both prepared release sets; follow [the release
handoff](release-review.md) rather than the old first-deployment steps below. Before
merging, generate pins from the catalogue currently staged in Railway (step 2
without `--keep`), with one `--release` per workflow, and commit them in the same
PR. Otherwise the server will not start while a catalogue is configured.

Read responses carry `executable`, `pinned_sha256` and `release`, and the server
tells Claude to run a code file only if its SHA-256 equals `pinned_sha256`. The
packages' `RUNTIME.md` should say the same. That check is a second layer: the
enforced control is the server-side match against reviewed pins, because
`RUNTIME.md` itself is served by the connector.

## 5. Optional access token

The connector is public by design. If it attracts abuse, set `WFI_CONNECTOR_TOKENS`
to a token generated with `openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`.
A WFI owner then enters the header `Authorization: Bearer <token>` when adding the
connector in Claude. Without it, `/mcp` answers 401. The information page stays public.

- Rotate without downtime: set `<old>,<new>`, update the header in Claude, then set `<new>`.
- The server keeps only SHA-256 digests in memory, compares in constant time and
  never logs or echoes the token.

## 6. Reference selections

Each `start_canon_assessment` or `start_wfi_workflow` call creates a selection;
the server holds at most 32. Selections unused for `WFI_SELECTION_IDLE_HOURS`
(default 8) are released when room is needed, and a released selection fails
visibly (`Unknown or lost selection`). Active selections are never released. Without
a token, anyone can still fill the free slots for that period. The token is the
control against deliberate exhaustion.

## 7. Logging

The service writes one JSON line per event to stdout: `ts`, `event` (`tool_call`,
`rpc` or `access_denied`) and, for tool calls, the tool name. Nothing else: no
arguments, prompts, paper or workflow text, error text, tokens or IP addresses.

Railway's edge separately records, for every request, the time, path, method, status,
IP address and user agent. This cannot be turned off. Retention follows the Railway
plan (Hobby 7 days, Pro 30 days of viewing). A Railway staff answer says logs are
stored for 90 days regardless of plan.

## 8. Acceptance check after deploy

1. `curl -s https://mcp.welfarefootprint.org/healthz` → `stage: "pilot"`, `workflows_pinned: true`.
2. Open `https://mcp.welfarefootprint.org/` → the pilot / fictional-data notice and the connector URL.
3. A WFI owner adds the connector in Claude (Organization settings → Connectors → Add → Custom → Web,
   URL `…/mcp`; the header only if a token is set). The five tools appear and a workflow starts.
4. Edit one character of a workflow file in a copy of the catalogue and start the server
   locally with it: startup fails, naming that file.
5. Railway logs show `tool_call` lines with the tool name only.
