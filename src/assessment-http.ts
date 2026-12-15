/** WFI workflows connector (pilot): Streamable HTTP MCP at /mcp and an information
 * page at /. Workflow instructions and Canon references are public, so no sign-in
 * is required; an optional rotatable token can restrict /mcp. Every workflow file
 * must match the reviewed release pins compiled into the build. No paper uploads
 * or private Canon.
 */
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { AssessmentReferenceSessions, registerAssessmentReferenceTools } from "./assessment-mcp.js";
import { createHttpFetcher, type Fetcher } from "./fetch-canon.js";
import { WorkflowFileDelivery } from "./workflow-file-delivery.js";
import { WorkflowCatalogue, registerWorkflowTools } from "./workflow-mcp.js";
import { ConnectorAccess } from "./access-token.js";
import { AuditLog, recordRequests } from "./audit-log.js";
import { INFO_PAGE_HEADERS, infoPage } from "./info-page.js";
import { committedWorkflowPins } from "./workflow-pins.js";
import { deploymentCatalogue } from './deployment-catalogue.js';

export const PUBLIC_REPOSITORY = {
  organization: "welfare-footprint-institute", repository: "wfi-scientific-canon-public", branch: "main",
};
export const HTTP_VERSION = "0.6.0";
const RAILWAY_HEALTHCHECK_HOST = "healthcheck.railway.app";
const instructions = "WFI workflow pilot, for use with fictional data only; not scientific approval. " +
  "Use start_canon_assessment once at the start of an assessment and keep its selection_id and revision. " +
  "In the default sections mode, read every required reference with read_canon_sections and follow next_section through all numbered sections. For the explicitly selected ChatGPT files prototype, use delivery_mode=files with entry_ids instead: verify the actual snapshot/receipt pair, then inspect every required available source and indexed dependency in bounded local outputs. Do not mix remote-section receipts with local file inspection. Reference reading is internal setup, not a paper stage or a user-confirmation boundary: after inspecting one execution-tool result, immediately make the next read in the SAME assistant turn until the available checklist is complete. Receiving or hashing files is not content inspection. Report an actual access, quota or context limit honestly with unread ranges; do not silently skip them. " +
  "Keep review labels, missing dependencies and actual coverage explicit; a digest is not proof that a source was read. " +
  "Missing required references block a complete scientific assessment: report them rather than filling the gap from memory or unindexed or private sources. " +
  "The service takes reference identifiers only, not paper content or personal data. " +
  "Selections last only for this server process and are released after a long period without use; if one is lost, report it rather than silently starting again with newer references.";
const workflowInstructions = " When WFI is invoked without a specific workflow, including a bare WFI mention, greeting or request to get started, call list_wfi_workflows FIRST. Show ALL returned workflows immediately as a numbered list with each name and short description, then ask which one the person wants. Never ask them to name a workflow before showing the choices, omit choices, or default to Module I. Wait for their choice before calling start_wfi_workflow or selecting Canon. " +
  "If they name a workflow, start that one for a NEW assessment only. If they ask to reopen a saved assessment, keep its saved identity and provenance and ask for the file only if it isn't attached. Do not start a workflow, select Canon or show a new-assessment menu during reopening. " +
  "Read the saved run record before the checker lookup: workflow_id must be run.tool_id, NOT run.package_id or a package name/version prefix. For example, Neurophilosopher uses workflow_id=neurophilosopher, not wfi-neurophilosopher. Module I compact records use workflow_id=module-i. Call list_wfi_workflows with that workflow_id and the exact saved run.package_version. If the workflow identifier is rejected, recheck those saved fields and retry with the tool ID; do not conclude that the package version is missing. An unavailable exact version must still stop recovery without substituting latest. " +
  "For a new assessment, start_wfi_workflow returns the file manifest and already selects Canon, so no separate selection is needed. Follow package_download.verification_gate before ANY extraction, then read the checked local workflow files. read_wfi_workflow_file is an explicit fallback, not the default loading route. " +
  "No module ZIP or project setup is required. Workflow code files are pinned to a reviewed release: check a file's SHA-256 against pinned_sha256 before running it. " +
  "The person's own instructions take precedence over these suggestions.";

export async function startAssessmentHttp(opts: {
  port?: number; host?: string; publicOrigin?: string; fetcher?: Fetcher; workflows?: WorkflowCatalogue;
  /** Optional: when set, /mcp requires one of its tokens. */
  access?: ConnectorAccess; delivery?: WorkflowFileDelivery;
  audit?: AuditLog; selectionIdleMs?: number; now?: () => number;
} = {}) {
  // Reject configuration before binding. A failed startup must not leave a
  // listening health endpoint behind when the hosted entrypoint catches errors.
  const candidate = new URL(opts.publicOrigin ?? "http://127.0.0.1");
  if (candidate.username || candidate.password || candidate.pathname !== "/" || candidate.search || candidate.hash ||
      !(candidate.protocol === "https:" || (candidate.protocol === "http:" && candidate.hostname === "127.0.0.1"))) {
    throw new Error("Use an exact HTTPS origin or loopback");
  }
  if (candidate.protocol === "https:" && opts.workflows && !opts.workflows.pinned) {
    throw new Error("Workflow files must match src/workflow-pins.json for a public HTTPS origin");
  }
  if (opts.delivery) {
    if (!opts.workflows) throw new Error("Workflow attachments require a catalogue");
    opts.delivery.assertActive(opts.workflows.list().workflows);
  }
  let origin = candidate.origin;
  const audit = opts.audit ?? new AuditLog();
  const active = new Set<McpServer>();
  const sessions = new AssessmentReferenceSessions({ repository: PUBLIC_REPOSITORY,
    fetcher: opts.fetcher ?? createHttpFetcher({ timeoutMs: 15000, maxBytes: 500000 }),
    idleMs: opts.selectionIdleMs, clock: opts.now });
  const http = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Robots-Tag", "noindex");
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
      res.end(JSON.stringify(body));
    };
    const read = req.method === "GET" || req.method === "HEAD";
    const health = () => send(200, { status: "ok", version: HTTP_VERSION, stage: "pilot", experimental: true,
      token_required: Boolean(opts.access), workflows_pinned: opts.workflows?.pinned ?? null,
      repository: PUBLIC_REPOSITORY, scientific_approval: false, paper_uploads: false });
    if (read && req.url === "/healthz" && req.headers.host === RAILWAY_HEALTHCHECK_HOST) { health(); return; }
    if (req.headers.host !== new URL(origin).host ||
        (req.headers.origin && req.headers.origin !== origin)) {
      send(403, { error: "untrusted origin or host" }); return;
    }
    if (read && req.url === "/") {
      res.writeHead(200, INFO_PAGE_HEADERS);
      res.end(req.method === "HEAD" ? undefined : infoPage({ origin, version: HTTP_VERSION, tokenRequired: Boolean(opts.access) }));
      return;
    }
    if (read && req.url === "/healthz") { health(); return; }
    if (req.url !== "/mcp") { send(404, { error: "not found or unsupported method" }); return; }
    if (opts.access && !opts.access.allows(req.headers.authorization)) {
      audit.record({ event: "access_denied" });
      send(401, { error: "unauthorized" }, { "WWW-Authenticate": 'Bearer realm="wfi-connector"' }); return;
    }
    if (req.method !== "POST") { send(405, { error: "not found or unsupported method" }); return; }
    if (active.size >= 16) { send(429, { error: "reference service busy; no selection changed" }); return; }
    const mcp = new McpServer({ name: opts.workflows ? "WFI workflow pilot" : "WFI public reference pilot", version: HTTP_VERSION },
      { instructions: instructions + (opts.workflows ? workflowInstructions + (opts.delivery ? " For ChatGPT with the verified guide prompt request delivery_mode=attachments. For Claude request delivery_mode=https, preserving its original verified-download route; HTTPS remains the backwards-compatible default. Authenticate the original publication using the separate WFI guide record in the current user message or actual independent tagged web retrieval; all original member and committed-pin checks remain mandatory before code. The original HTTPS transport remains the default for legacy callers and Claude; it is an explicit fallback for ChatGPT attachment mode." : "") : "") });
    active.add(mcp);
    registerAssessmentReferenceTools(mcp, sessions, origin);
    if (opts.workflows) registerWorkflowTools(mcp, opts.workflows, sessions, opts.delivery, origin);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { active.delete(mcp); void mcp.close(); });
    try {
      const chunks: Buffer[] = []; let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 16384) { send(413, { error: "request too large" }); return; }
        chunks.push(chunk);
      }
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      recordRequests(audit, body);
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      if (!res.headersSent) send(400, { error: "invalid reference request" });
      else res.end();
    }
  });
  http.requestTimeout = 20000; http.headersTimeout = 15000; http.keepAliveTimeout = 5000;
  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(opts.port ?? 0, opts.host ?? "127.0.0.1", () => {
      http.removeListener("error", reject);
      resolve();
    });
  });
  if (opts.publicOrigin === undefined) {
    const address = http.address();
    origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  }
  return { origin, async close() {
    for (const mcp of active) await mcp.close();
    http.closeAllConnections();
    await new Promise<void>(resolve => http.close(() => resolve()));
  } };
}

async function main() {
  const env = process.env;
  const publicOrigin = env.WFI_PUBLIC_ORIGIN ?? (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : undefined);
  const access = ConnectorAccess.fromEnvironment(env);
  const catalogue = deploymentCatalogue(env);
  const pins = committedWorkflowPins();
  if (Object.keys(pins.workflows).length && catalogue === undefined) {
    throw new Error("Pinned workflow catalogue is required; no reference-only substitute");
  }
  // A configured catalogue must match the reviewed pins compiled into this build.
  const workflows = catalogue === undefined ? undefined : new WorkflowCatalogue(catalogue, { pins });
  const delivery = new WorkflowFileDelivery();
  const idleHours = env.WFI_SELECTION_IDLE_HOURS ? Number(env.WFI_SELECTION_IDLE_HOURS) : undefined;
  const pilot = await startAssessmentHttp({ port: Number(env.PORT ?? 8080), host: "0.0.0.0", publicOrigin, workflows, access, delivery,
    selectionIdleMs: idleHours === undefined ? undefined : Math.round(idleHours * 3600 * 1000) });
  // Startup facts only: never tokens or other secrets.
  console.log(JSON.stringify({ ts: new Date().toISOString(), startup: "wfi-mcp", version: HTTP_VERSION, origin: pilot.origin,
    token_required: Boolean(access), workflows: workflows ? workflows.list().workflows.length : 0, workflows_pinned: workflows?.pinned ?? false }));
  process.on("SIGTERM", async () => { await pilot.close(); process.exit(0); });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch(() => {
    // Configuration/pin errors can contain operator-supplied values. Keep raw
    // diagnostics in local checks; never emit them from the hosted entrypoint.
    console.error(JSON.stringify({ ts: new Date().toISOString(), event: "startup_failed" }));
    process.exitCode = 1;
  });
}
