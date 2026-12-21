import { createHash, randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startAssessmentHttp, PUBLIC_REPOSITORY } from "../src/assessment-http.js";
import { AssessmentReferenceSessions } from "../src/assessment-mcp.js";
import { ConnectorAccess } from "../src/access-token.js";
import { AuditLog } from "../src/audit-log.js";
import { WorkflowCatalogue } from "../src/workflow-mcp.js";
import { pinsFromCatalogue } from "../src/workflow-pins.js";
import { baseIndexObject } from "./fixtures.js";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const token = () => randomBytes(32).toString("base64url");

function canonFetcher() {
  const raw = `https://raw.githubusercontent.com/${PUBLIC_REPOSITORY.organization}/${PUBLIC_REPOSITORY.repository}`;
  return async (url: string) => {
    if (url.startsWith("https://api.github.com/")) return JSON.stringify({ sha: "1".repeat(40) });
    if (url.endsWith("/canon_index.yaml")) return JSON.stringify(baseIndexObject());
    if (url === `${raw}/${"1".repeat(40)}/canon/terminology.md`) return "Invented terminology text.\n";
    throw new Error("Unexpected fixture request");
  };
}
function pinnedWorkflows() {
  const file = (text: string) => ({ text, bytes: Buffer.byteLength(text), sha256: sha(text) });
  const catalogue = { schema_version: "wfi.workflow-catalogue/0.1", workflows: [{
    id: "module-i", name: "Invented Module I fixture", description: "Synthetic test only",
    package_id: "invented", package_version: "0.1", archive_sha256: "1".repeat(64),
    files: { "SKILL.md": file("Invented instructions.\n"), "workflow_runtime.py": file("print('invented helper')\n") } }] };
  return new WorkflowCatalogue(catalogue, { pins: pinsFromCatalogue(catalogue.workflows, { "module-i": "invented-release-v0.1" }) });
}

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { while (cleanups.length) await cleanups.pop()!(); });

async function connector(opts: { access?: ConnectorAccess } = {}) {
  const lines: string[] = [];
  const server = await startAssessmentHttp({ fetcher: canonFetcher(), workflows: pinnedWorkflows(), access: opts.access,
    audit: new AuditLog(line => lines.push(line)) });
  cleanups.push(() => server.close());
  return { server, lines, origin: server.origin };
}
async function client(origin: string, headers: Record<string, string> = {}) {
  const c = new Client({ name: "public-check", version: "0.1" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { requestInit: { headers } }));
  cleanups.push(() => c.close());
  return c;
}
const decode = (r: any) => { expect(r.isError).toBeFalsy(); return JSON.parse(r.content[0].text); };
const initialize = (origin: string, headers: Record<string, string> = {}) => fetch(`${origin}/mcp`, { method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {},
    clientInfo: { name: "anonymous", version: "0" } } }) });

describe("public connector", () => {
  it("works without sign-in, serves all five tools and pinned files, and logs only time and tool name", async () => {
    const { origin, lines } = await connector();
    const c = await client(origin);
    expect((await c.listTools()).tools.map(t => t.name).sort()).toEqual(
      ["list_wfi_workflows", "read_canon_sections", "read_wfi_workflow_file", "start_canon_assessment", "start_wfi_workflow"]);
    expect(decode(await c.callTool({ name: "list_wfi_workflows", arguments: {} })).status).toBe("pilot");
    const workflow = decode(await c.callTool({ name: "start_wfi_workflow", arguments: { workflow_id: "module-i" } }));
    const code = decode(await c.callTool({ name: "read_wfi_workflow_file", arguments: { ...workflow.first_read.arguments, file: "workflow_runtime.py" } }));
    expect(code).toMatchObject({ executable: true, pinned_sha256: sha("print('invented helper')\n"), release: "invented-release-v0.1" });
    await c.callTool({ name: "read_canon_sections", arguments: { selection_id: workflow.reference_selection.selection_id,
      entry_id: "Confidential paper sentence about hens", first_section: 1 } });

    const events = lines.map(l => JSON.parse(l));
    expect(events.filter(e => e.event === "tool_call").map(e => e.tool)).toEqual(
      ["list_wfi_workflows", "start_wfi_workflow", "read_wfi_workflow_file", "read_canon_sections"]);
    for (const e of events) expect(Object.keys(e).every(k => ["ts", "event", "tool", "method"].includes(k))).toBe(true);
    expect(lines.join("\n")).not.toMatch(/Confidential|hens|module-i|workflow_runtime|invented|selection/);

    const page = await fetch(`${origin}/`);
    expect(page.headers.get("content-type")).toContain("text/html");
    const html = await page.text();
    expect(html).toContain("use fictional data only");
    expect(html).toContain(`${origin}/mcp`);
    expect((await (await fetch(`${origin}/healthz`)).json())).toMatchObject({ stage: "pilot", token_required: false, workflows_pinned: true });
  });

  it("with a token configured, requires it on /mcp, accepts either rotation token and never logs it", async () => {
    const current = token(), next = token();
    const { origin, lines } = await connector({ access: new ConnectorAccess([current, next]) });
    for (const headers of [{}, { authorization: `Bearer ${token()}` }, { authorization: current }, { authorization: `Basic ${current}` }]) {
      const response = await initialize(origin, headers);
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe('Bearer realm="wfi-connector"');
    }
    for (const t of [current, next]) expect((await initialize(origin, { authorization: `Bearer ${t}` })).status).toBe(200);
    const c = await client(origin, { authorization: `Bearer ${next}` });
    expect((await c.listTools()).tools).toHaveLength(5);
    expect((await fetch(`${origin}/`)).status).toBe(200); // the info page stays public
    expect(lines.join("\n")).not.toContain(current);
    expect(lines.join("\n")).not.toContain(next);
    expect(lines.filter(l => JSON.parse(l).event === "access_denied")).toHaveLength(4);
  });

  it("validates token configuration without echoing it", () => {
    expect(ConnectorAccess.fromEnvironment({})).toBeUndefined();
    expect(() => new ConnectorAccess(["short"])).toThrow("32-256 characters");
    expect(() => new ConnectorAccess([token(), token(), token()])).toThrow("one or two");
    try { ConnectorAccess.fromEnvironment({ WFI_CONNECTOR_TOKENS: "not valid because of spaces in it at all" }); } catch (e) {
      expect(String(e)).not.toContain("spaces");
    }
    expect(ConnectorAccess.fromEnvironment({ WFI_CONNECTOR_TOKENS: `${token()}, ${token()}` })).toBeInstanceOf(ConnectorAccess);
  });

  it("rejects invalid public origins before opening a listener", async () => {
    const listen = vi.spyOn(Server.prototype, "listen").mockImplementation(() => {
      throw new Error("Unexpected listener during invalid configuration");
    });
    try {
      for (const publicOrigin of ["invalid", "http://untrusted.invalid", "https://example.org/path", "https://user:secret@example.org"]) {
        await expect(startAssessmentHttp({ publicOrigin })).rejects.toThrow();
      }
      expect(listen).not.toHaveBeenCalled();
    } finally { listen.mockRestore(); }
  });

  it("rejects binding failure rather than hanging or emitting an unhandled server error", async () => {
    const blocker = createServer();
    await new Promise<void>(resolve => blocker.listen(0, "127.0.0.1", resolve));
    const address = blocker.address();
    expect(address && typeof address === "object").toBeTruthy();
    try {
      const port = typeof address === "object" && address ? address.port : 0;
      await expect(startAssessmentHttp({ port })).rejects.toMatchObject({ code: "EADDRINUSE" });
    } finally { await new Promise<void>(resolve => blocker.close(() => resolve())); }
  });

  it("starts on a public HTTPS origin without sign-in when workflows are pinned", async () => {
    const server = await startAssessmentHttp({ publicOrigin: "https://mcp.welfarefootprint.org", workflows: pinnedWorkflows() });
    expect(server.origin).toBe("https://mcp.welfarefootprint.org");
    await server.close();
  });
});

describe("reference selection capacity", () => {
  it("expires idle selections on reads too and invalid reads do not refresh their lifetime", async () => {
    let clock = 0;
    const sessions = new AssessmentReferenceSessions({ repository: PUBLIC_REPOSITORY, fetcher: canonFetcher(),
      idleMs: 60000, clock: () => clock });
    const selected = await sessions.start();
    clock = 50000;
    await expect(sessions.read({ selection_id: selected.selection_id, entry_id: "missing", first_section: 1, section_count: 1 }))
      .rejects.toThrow("Unknown canon entry");
    clock = 60000;
    await expect(sessions.read({ selection_id: selected.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 }))
      .rejects.toThrow("Unknown or lost selection");
  });
  it("releases selections unused for the idle period, never active ones, and fails visibly for released ones", async () => {
    let clock = 1_000_000_000;
    const sessions = new AssessmentReferenceSessions({ repository: PUBLIC_REPOSITORY, fetcher: canonFetcher(),
      maxSelections: 2, idleMs: 60 * 60 * 1000, clock: () => clock });
    const abandoned = await sessions.start();
    const active = await sessions.start();
    await expect(sessions.start()).rejects.toThrow("Selection capacity reached");

    clock += 50 * 60 * 1000;
    await sessions.read({ selection_id: active.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 });
    clock += 20 * 60 * 1000; // abandoned: idle 70 min; active: idle 20 min
    const fresh = await sessions.start();
    expect(fresh.selection_lifetime).toContain("released after 1 hours without use");
    await expect(sessions.read({ selection_id: abandoned.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 }))
      .rejects.toThrow("Unknown or lost selection");
    const stillThere = await sessions.read({ selection_id: active.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 });
    expect(stillThere.selection_id).toBe(active.selection_id);
    await expect(sessions.start()).rejects.toThrow("Selection capacity reached");
  });
});

it("does not log caller-supplied unknown tool or RPC names", () => {
  const lines: string[] = [], audit = new AuditLog(line => lines.push(line));
  audit.record({ event: "tool_call", tool: "confidential_paper_title" });
  audit.record({ event: "rpc", method: "confidential/paper" });
  expect(lines.join("\n")).not.toContain("confidential");
  expect(lines.map(line => JSON.parse(line))).toEqual([
    expect.objectContaining({ tool: "[unrecognised]" }), expect.objectContaining({ method: "[unrecognised]" }),
  ]);
});

it("keeps the first workflow readable after 40 sequential starts over MCP", async () => {
  const { origin } = await connector();
  const c = await client(origin);
  const ids = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const start = decode(await c.callTool({ name: "start_wfi_workflow", arguments: { workflow_id: "module-i" } }));
    expect(start.reference_selection).toBeTruthy();
    ids.add(start.reference_selection.selection_id);
  }
  expect(ids.size).toBe(40);
  for (const id of [Array.from(ids)[0], Array.from(ids)[39]]) {
    const result = decode(await c.callTool({ name: "read_canon_sections", arguments: {
      selection_id: id, entry_id: "terminology", first_section: 1, section_count: 1,
    } }));
    expect(result.selection_id).toBe(id);
    expect(result.sections[0].text).toBe("Invented terminology text.\n");
    expect(result.entry.status).toBe("draft_for_scientific_review");
    expect(result.scientific_approval).toBe("not_established");
  }
});
