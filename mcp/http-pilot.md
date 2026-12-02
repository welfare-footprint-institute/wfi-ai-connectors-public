# Experimental public-reference HTTP pilot

`node dist/assessment-http.js` starts the SDK Streamable HTTP route at `/mcp`.
It uses this repository's assessment-scoped client and tools. It does not replace
the existing stdio entry point or modify the Canon publisher. `PORT` supplies the
listening port; Railway's assigned `RAILWAY_PUBLIC_DOMAIN` supplies the exact
HTTPS origin. Local checks use loopback. Stage only explicit built inputs and
the license; do not deploy a workbench, credentials, private sources or cases.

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
not a durable multi-user service guarantee. No authentication protects this
route: only already-public references belong here, and handles are not access
credentials. Private case handling is outside this service.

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
handles after restart, route/host/origin and size failures. Native product
behavior, unaided setup and scientific validity require their own evidence.
