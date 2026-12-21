# Shared Canon storage prototype

**Testing only. Do not deploy.** The connector reached its 32-selection limit during ordinary Chat tests. This branch is separate from the attachment-delivery change. It does not automate reference reading or change scientific requirements.

Each admitted assessment resolves the current published branch and validates the index. It keeps its own selection ID, selection time, prepared section totals, failures and idle lifetime. A prepared section total never proves inspection. Only a public, revision-specific index URL with the same index digest can reuse the parsed publication and source data. A conflicting index at an active immutable revision stops setup. Different revisions stay separate. A source's retrieval time records the actual upstream fetch and can predate a subsequent assessment. It does not record when a user or model read that source.

The prototype allows 128 active assessment handles by default and retains limits of 32 simultaneous starts, 32 distinct active publications, 500,000 UTF-8 bytes per source and 16 MiB of source text per process. The latter is not a bound on total process memory. The default idle lifetime remains eight hours. A read in progress protects its selection. The final expired handle releases the shared snapshot on the next request. Nothing persists across restarts. A failed read remains failed for the requesting assessment, but does not poison future attempts in other assessments.

## Synthetic comparison

Same 128 sequential starts against 7506c63 and this branch. Request one 400,000-byte invented source per assessment. Change the published revision and text after start 64. Read the original selection again, then advance the clock eight hours and confirm expiry. No external API or real paper.

| Measure | Previous build | Prototype |
|---|---:|---:|
| Admitted assessments | 32 | 128 |
| Capacity rejections | 96 | 0 |
| Revision checks and index loads, each | 32 | 128 |
| Source body fetches | 32 | 2 |
| Source text fetched, bytes | 12,800,000 | 800,000 |

Both implementations kept the original revision for the first assessment. Only the prototype admitted new starts after the revision changed. A separate local MCP check exercises 40 sequential workflow starts, then reads the first and last selections. Synthetic results cannot establish hosted throughput, user-facing reliability or a savings in ChatGPT operations. Each start still needs upstream access. This does not increase upstream quotas or remove the risk of exhaustion.

## Release decision

Hold production at 7506c63. A separate staging exercise must verify memory and upstream limits, recovery after expiry, isolation, and matched end-to-end trials before any deployment decision. Do not restart production to clear active assessments.
