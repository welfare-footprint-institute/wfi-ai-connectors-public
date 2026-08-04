# WFI Canon MCP Server

A thin, read-only, index-driven [Model Context Protocol](https://modelcontextprotocol.io)
server that exposes the public **WFI Scientific Canon** to MCP-compatible clients
such as Claude Code.

It is **not** an alternative source of scientific truth. It retrieves a
machine-readable canon index from the public Canon repository and returns the
source files that index declares as AI-accessible. It does not summarize,
rewrite, or invent Canon content.

The public Canon is a curated mirror and may lag behind internal scientific
review. This connector exposes the public snapshot only; it does not retrieve
private review branches or imply that the public snapshot is the newest internal
scientific state.

## Purpose

- Make the public Canon readily accessible to MCP clients.
- Stay a thin adapter: the Canon repository remains self-describing via
  `canon_index.yaml`, and this server reflects that index without code changes.
- Be safe by construction: read-only, index-allowlisted retrieval only.
- Help clients preserve the distinction between the complete WFF Analytical
  Architecture and the embedded Causal-Affective Cascade without hard-coding a
  competing scientific representation in the connector.

## Scientific-use caution

Clients using this connector must treat retrieved material as source text and
respect each file’s status marker.

Where the indexed public Canon includes the architecture clarification, use:

- **WFF Analytical Architecture** for the complete modular, branching, and
  convergent framework; and
- **Causal-Affective Cascade** for
  `Circumstances → Biological Consequences → Affective Experiences`.

Do not append Welfare Metrics to that cascade and describe the full sequence as
causal. Welfare Metric construction involves Affective Quantification,
epidemiological scaling, Life-Fate Accounting, denominator calculation, and
expression.

Do not collapse Cumulative Pain and Cumulative Pleasure or their respective
intensity categories into a primary scalar score.

If the public Canon has not yet been synchronized with a reviewed internal
change, the connector cannot repair that gap. State that the retrieved material
is the current public snapshot and defer current internal scientific status to
WFI’s controlled review process.

## What it exposes

**Tools**

- `get_index` — return validated Canon index metadata (entries and/or bundles).
- `list_entries` — list indexed entries, optionally filtered by `role`,
  `exposure_level`, `tag`, or `wff_module`.
- `get_entry` — retrieve one entry by stable ID (metadata, plus content if
  asked).
- `get_entries` — retrieve multiple entries by stable IDs.
- `get_bundle` — retrieve all entries in an indexed bundle.
- `search_index` — search **only the index metadata** (not the web, not full
  repository contents).

**Resources**

- One resource per indexed entry, with URIs like
  `wfi-canon://entry/terminology`. The registered MCP resource list is derived
  from the Canon index at server startup. If `canon_index.yaml` changes, restart
  the local MCP server to refresh the registered MCP resource list.

**Prompts**

- `orient_to_wfi_canon` — loads core orientation and, where indexed, the
  analytical-architecture entry;
- `check_wff_terminology` — checks requested terminology against retrieved
  Canon material; and
- `load_wff_modules` — loads the module bundle and requests a graph-compatible
  summary rather than the obsolete four-level causal-chain formulation.

## Requirements

- Node.js 20 or newer.

## Installation

```bash
cd wfi-ai-connectors-public
npm install
```

## Build

```bash
npm run build
```

This compiles `src/` to `dist/` and type-checks the project.

## Test

```bash
npm test
```

Tests cover index schema validation, path-safety rejection, ID/bundle integrity,
fetch size/cache behavior, tool behavior, and resource URI mapping. Tests use
fixtures and do not require network access.

## Run

After building:

```bash
npm start          # node dist/index.js
```

Or run directly from TypeScript during development:

```bash
npm run dev        # tsx src/index.ts
```

The server speaks MCP over **stdio**. It is normally launched by an MCP client
rather than run by hand; when run manually it will wait for an MCP client on
stdin/stdout and log status to stderr.

## Claude Code setup

See `example-claude-code-config.json` for a ready-to-edit configuration. The
example uses placeholders rather than a hard-coded absolute path; replace the
path with the location of this repository on your machine.

Typical steps:

1. `npm install` and `npm run build` in this repository.
2. Add the server to your Claude Code MCP configuration (see the example file),
   pointing the command at `dist/index.js` in your local clone.
3. Restart Claude Code so it picks up the new MCP server.

This repository intentionally does **not** ship a root `.mcp.json` and does not
auto-register the server. Registration is left to the user.

## Overriding the index URL

By default the server reads the production public index:

```text
https://raw.githubusercontent.com/welfare-footprint-institute/wfi-scientific-canon-public/main/canon_index.yaml
```

Set `WFI_CANON_INDEX_URL` to test another **publicly accessible** index before it
is merged. The connector does not provide authenticated access to the private
internal Canon.

```bash
# bash
export WFI_CANON_INDEX_URL="https://raw.githubusercontent.com/welfare-footprint-institute/wfi-scientific-canon-public/<branch>/canon_index.yaml"
npm start
```

```powershell
# PowerShell
$env:WFI_CANON_INDEX_URL = "https://raw.githubusercontent.com/welfare-footprint-institute/wfi-scientific-canon-public/<branch>/canon_index.yaml"
npm start
```

The index's own `raw_base_url` controls where entry files are fetched from, and
it must point at `raw.githubusercontent.com`.

## Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `WFI_CANON_INDEX_URL` | production public `main` index URL | Canon index location |
| `WFI_CANON_MAX_FILE_BYTES` | `500000` | Max bytes per retrieved file |
| `WFI_CANON_FETCH_TIMEOUT_MS` | `10000` | Per-request network timeout |
| `WFI_CANON_CACHE_TTL_MS` | `300000` | In-memory cache TTL |

## How to verify the server

1. `npm test` passes.
2. `npm run build` succeeds.
3. With the server configured in your MCP client, list resources and confirm one
   `wfi-canon://entry/...` resource per indexed entry.
4. Call `list_entries` and confirm entries are returned.
5. Call `get_entry` for `ai_use`, `terminology`, `deprecated_terms`, `module_i`,
   `module_iii`, and `resolved_methodological_decisions` and confirm content is
   retrieved with a source metadata block.
6. After the public Canon mirrors the architecture clarification, confirm an
   `analytical_architecture` entry is indexed and that
   `orient_to_wfi_canon`/`load_wff_modules` request it.
7. Confirm the module-loading prompt does not contain
   `Circumstances → Biological Consequences → Affective Experiences → Welfare Metrics`
   as one causal chain.

## Security

See `security.md`. In short: read-only, no arbitrary URL or path fetching,
index allowlist only, no credentials, no GitHub writes, no private repos, and a
prompt-injection caution for retrieved text.
