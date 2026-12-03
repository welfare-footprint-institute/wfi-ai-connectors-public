/** Experimental public-reference transport. No paper uploads or private Canon. */
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { AssessmentReferenceSessions, registerAssessmentReferenceTools } from "./assessment-mcp.js";
import { createHttpFetcher, type Fetcher } from "./fetch-canon.js";
import { WorkflowCatalogue, registerWorkflowTools } from "./workflow-mcp.js";

export const PUBLIC_REPOSITORY = {
  organization: "welfare-footprint-institute", repository: "wfi-scientific-canon-public", branch: "main",
};
export const HTTP_VERSION = "0.2.0";
const instructions = "Experimental WFI public-reference pilot, not scientific approval. " +
  "Use start_canon_assessment once at assessment start; retain its selection_id and revision. " +
  "For every reference required by the workflow, read all numbered sections using read_canon_sections, following next_section. " +
  "Keep review labels, missing dependencies and actual coverage explicit. A digest is not proof you read a source. " +
  "Missing required references block a complete scientific assessment. Never substitute memory or unindexed/private sources. " +
  "The service accepts reference identifiers only: do not send paper content or personal data. " +
  "Selections last only for this server process. If lost, report failure rather than silently starting with newer references.";

export async function startAssessmentHttp(opts: {
  port?: number; host?: string; publicOrigin?: string; fetcher?: Fetcher; workflows?: WorkflowCatalogue;
} = {}) {
  let origin: string;
  const active = new Set<McpServer>();
  const sessions = new AssessmentReferenceSessions({ repository: PUBLIC_REPOSITORY,
    fetcher: opts.fetcher ?? createHttpFetcher({ timeoutMs: 15000, maxBytes: 500000 }) });
  const http = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Robots-Tag", "noindex");
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.host !== new URL(origin).host ||
        (req.headers.origin && req.headers.origin !== origin)) {
      send(403, { error: "untrusted origin or host" }); return;
    }
    if ((req.method === "GET" || req.method === "HEAD") && req.url === "/healthz") {
      send(200, { status: "ok", version: HTTP_VERSION, experimental: true,
        repository: PUBLIC_REPOSITORY, scientific_approval: false, paper_uploads: false }); return;
    }
    if (req.url !== "/mcp" || req.method !== "POST") {
      send(req.url === "/mcp" ? 405 : 404, { error: "not found or unsupported method" }); return;
    }
    if (active.size >= 16) { send(429, { error: "reference service busy; no selection changed" }); return; }
    const mcp = new McpServer({ name: opts.workflows ? "WFI workflow pilot" : "WFI public reference pilot", version: HTTP_VERSION }, {
      instructions: instructions + (opts.workflows ? " For WFI analytical work, use list_wfi_workflows and start_wfi_workflow, then read the selected instructions through read_wfi_workflow_file. No module ZIP or project setup is required. start_wfi_workflow already selects Canon; retain that selection instead of starting another." : "") });
    active.add(mcp);
    registerAssessmentReferenceTools(mcp, sessions);
    if (opts.workflows) registerWorkflowTools(mcp, opts.workflows, sessions);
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
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      if (!res.headersSent) send(400, { error: "invalid reference request" });
      else res.end();
    }
  });
  http.requestTimeout = 20000; http.headersTimeout = 15000; http.keepAliveTimeout = 5000;
  await new Promise<void>(resolve => http.listen(opts.port ?? 0, opts.host ?? "127.0.0.1", resolve));
  const address = http.address();
  const candidate = new URL(opts.publicOrigin ?? `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`);
  if (candidate.username || candidate.password || candidate.pathname !== "/" || candidate.search || candidate.hash ||
      !(candidate.protocol === "https:" || (candidate.protocol === "http:" && candidate.hostname === "127.0.0.1"))) {
    await new Promise<void>(resolve => http.close(() => resolve()));
    throw new Error("Use an exact HTTPS origin or loopback");
  }
  origin = candidate.origin;
  return { origin, async close() {
    for (const mcp of active) await mcp.close();
    http.closeAllConnections();
    await new Promise<void>(resolve => http.close(() => resolve()));
  } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  const catalogueData = process.env.WFI_WORKFLOW_CATALOGUE_GZIP_BASE64;
  let workflows: WorkflowCatalogue | undefined;
  if (catalogueData) {
    if (catalogueData.length > 100000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(catalogueData)) throw new Error("Invalid workflow catalogue configuration");
    workflows = new WorkflowCatalogue(JSON.parse(gunzipSync(Buffer.from(catalogueData, "base64"),
      { maxOutputLength: 6 * 1024 * 1024 }).toString("utf8")));
  }
  const pilot = await startAssessmentHttp({ port: Number(process.env.PORT ?? 8080), host: "0.0.0.0",
    publicOrigin: domain ? `https://${domain}` : undefined, workflows });
  console.log(`WFI experimental public-reference transport ${HTTP_VERSION}`);
  process.on("SIGTERM", async () => { await pilot.close(); process.exit(0); });
}
