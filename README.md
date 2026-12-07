> **7 December pilot preparation:** pinned release candidates and safeguards are
> prepared for review; they are not published or deployed. Public access remains
> the default. Read [release review and handoff](mcp/release-review.md) for the
> two release identities, controlled publication gates and hosting decisions.
> The existing researcher website remains in place.

# WFI AI Connectors

This repository contains public, read-only connector specifications for AI tools that need to retrieve selected files from the WFI Scientific Canon.

The canonical scientific content is not stored here. The connectors retrieve the curated public Canon mirror:

`welfare-footprint-institute/wfi-scientific-canon-public`

The private internal Canon may contain review-tracked changes before they are propagated to the public mirror. This repository cannot retrieve those private branches and must not imply that the public snapshot is necessarily the newest internal scientific state.

This repository provides connector specifications and read-only adapters, including OpenAPI schemas for Custom GPT Actions and MCP transports.

## Current connectors

### ChatGPT Action (existing)

- `chatgpt-actions/wfi-canon-reader.openapi.yaml`

This OpenAPI schema allows a Custom GPT to retrieve selected live files from the public WFI Scientific Canon mirror using public raw GitHub URLs.

The schema can be imported from:

`https://raw.githubusercontent.com/welfare-footprint-institute/wfi-ai-connectors-public/main/chatgpt-actions/wfi-canon-reader.openapi.yaml`

### MCP server (local stdio)

- `mcp/` (documentation) and `src/` (implementation)

A local stdio MCP server that makes the public WFI Scientific Canon available to MCP-compatible clients such as Claude Code and similar tools.

Key properties:

- It reads the **live public Canon index** (`canon_index.yaml`) from the public-mirror repository and exposes only entries that index declares as AI-accessible.
- It is **read-only and index-driven**. It performs no GitHub writes, opens no issues or PRs, and accesses no private repositories.
- It **does not duplicate Canon content**. It retrieves and returns source material; it does not summarize or invent scientific content.
- The Canon structure is **not hard-coded** in the server. The only hard-coded default is the public Canon index URL, which is overridable via `WFI_CANON_INDEX_URL`.
- Orientation prompts are designed not to hard-code the obsolete four-level causal-chain formulation. Once the public mirror includes the reviewed architecture clarification, clients should retrieve and use the indexed `analytical_architecture` entry.

See `mcp/README.md` for setup and `mcp/security.md` for the security model.

### WFI workflows connector (HTTP pilot)

The separate assessment adapter selects the latest public Canon revision once at
the start of an assessment and keeps subsequent reads on that revision. A new
assessment selects again. It exposes `start_canon_assessment` and
`read_canon_sections`, with bounded numbered sections, source identities and
unchanged review labels.

After building, `node dist/assessment-http.js` starts the HTTP entry point. It is
a **pilot for use with fictional data only**. It needs no sign-in, because what it
serves is public; an optional rotatable token can restrict it. It serves only
workflow files that match reviewed release pins and logs only the time and tool
name. See [HTTP setup and limits](mcp/http-pilot.md), [pilot operations](mcp/pilot-operations.md)
(domain, deploys, pins, token, logging) and
[assessment/publication integration notes](mcp/assessment-pilot.md).
The existing Action and stdio entry points retain their behavior. The HTTP
adapter serves public references only; it accepts no papers or private Canon.
Selections are process-local and lost visibly after restart. It is not a
production availability guarantee or scientific approval. The included
publication-impact helper is a prototype seam, not an installed Canon
publication safeguard.

## Scientific-use guardrail

The complete WFF must not be reduced to a simple causal chain.

Use **Causal-Affective Cascade** only for:

`Circumstances → Biological Consequences → Affective Experiences`

Do not append Welfare Metrics and call the complete sequence causal. Welfare Metric construction involves Affective Quantification, epidemiological scaling, Life-Fate Accounting, denominator calculation, and expression within the broader WFF Analytical Architecture.

This guardrail does not make the connector an independent scientific source. Clients must retrieve the relevant Canon files and respect their status markers. If the public mirror has not yet incorporated a reviewed internal change, state that limitation rather than silently treating connector guidance as superseding the Canon.

## Scope

This repository is for connector specifications only.

It should not contain:

- workshop participant instructions;
- workshop agendas;
- scientific Canon content;
- draft methodology;
- unpublished WFI material;
- internal strategy;
- app prototypes;
- GPT templates for individual tools;
- screenshots;
- participant exercises;
- private keys, tokens, or credentials.

## Authentication

The current connectors are read-only and use public files, so no authentication is required. The HTTP pilot can optionally require a rotatable token; see [pilot operations](mcp/pilot-operations.md#5-optional-access-token).

When configuring the Custom GPT Action, set authentication to `None`.

## Privacy policy requirement

Public GPTs using these actions must include a valid privacy policy URL in the GPT Action configuration.

Prefer the official Welfare Footprint Institute website privacy policy.

Do not use these connector files in a public GPT until that URL is available.

## Instructions vs external source material

Instructions define the GPT’s behavior and task.

The GitHub Canon is external source material retrieved through an Action or MCP server.

Avoid copying full Canon definitions into the GPT Instructions field. Short orientation safeguards may direct the model to retrieve the relevant architecture and module files, but they do not replace those files.

## License scope

The MIT license in this repository applies to the connector specifications in this repository.

It does not change the status, license, citation requirements, or governance of the WFI Scientific Canon content retrieved by these connectors.

## Maintainers

Welfare Footprint Institute

## Optional workflow-selection prototype

The HTTP pilot can optionally serve explicitly staged workflow instructions and helpers through the same connection as Canon retrieval. See [the workflow prototype contract](mcp/workflow-pilot.md). No real workflow catalogue is included here. With committed pins, the hosted entrypoint requires a matching staged catalogue and refuses to start without one; reference-only library/test use remains available. Native account acceptance and scientific clearance are separate.
