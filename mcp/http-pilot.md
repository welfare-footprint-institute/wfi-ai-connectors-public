# WFI workflows connector — HTTP pilot

`node dist/assessment-http.js` starts the SDK Streamable HTTP route at `/mcp` and
an information page at `/`. It uses this repository's assessment-scoped client
and tools. It does not replace the existing stdio entry point or modify the Canon
publisher. `PORT` supplies the listening port; `WFI_PUBLIC_ORIGIN` (falling back
to Railway's `RAILWAY_PUBLIC_DOMAIN`) supplies the exact HTTPS origin. Local
checks use loopback. The root `Dockerfile` prepares a controlled source build;
protected-main deployment, hosting and access configuration remain pending. See
[the release handoff](release-review.md) for the current state and required
sequence. [Pilot operations](pilot-operations.md) is a proposed Railway reference
runbook, not confirmation of the live setup.

**Access.** The workflow instructions and Canon references are public, so no
sign-in is required. An optional rotatable token (`WFI_CONNECTOR_TOKENS`) can
restrict `/mcp`. Every workflow file must match reviewed release pins compiled
into the build, and the log records only the time and tool name.

The trusted configuration fixes retrieval to WFI's public Canon repository.
Requests accept reference IDs and bounded section ranges, not arbitrary URLs or
paper payloads. No account, upload, source-write, database, model inference or
request-body logging is provided. Host/Origin and exact route checks apply;
protocol bodies are bounded to 16 KiB and active requests to 16. The container
runs as the Node user with locked dependencies and disabled install scripts.

One reference manager persists across protocol requests. Its current limits are
32 process-local selections and 16 MiB of cached source text. A restart loses
selections; capacity/lost-selection failures are explicit and must not trigger
silent reselection in an ongoing assessment. These are engineering-pilot limits,
not a durable multi-user service guarantee. Selections unused for
`WFI_SELECTION_IDLE_HOURS` (default 8) are released when capacity is needed;
active ones never are. Only public material belongs on this route, and handles
are not access credentials. Private case handling is outside this service.

Start returns the filtered catalogue, bundles and access policy as well as
revision/index identities. Hidden entries remain filtered out. Groupings do not
prove complete scientific dependencies; consumers must check their required
roles and loaded content. Review status remains unchanged, including drafts or
scaffolds. The service is not a scientifically approved Module I tool and has
not implemented the real pre-publication impact gate. Cleared public-tool
release requires that separate publication integration and scientific/material
clearance. Health reports explicitly say experimental and approval false.

Local SDK-over-HTTP tests cover actual initialization, source reconstruction,
cross-connection old/new reference consistency, hidden/unknown inputs, absent
handles after restart, route/host/origin and size failures, the optional token,
idle-selection release, pin enforcement and the content-free log. Native product
behavior, unaided setup and scientific validity require their own evidence.
