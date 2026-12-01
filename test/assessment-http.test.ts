import { expect, it } from "vitest";
import { request } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startAssessmentHttp, PUBLIC_REPOSITORY } from "../src/assessment-http.js";
import { baseIndexObject } from "./fixtures.js";

function fixture() {
  let current = "1".repeat(40);
  const raw = `https://raw.githubusercontent.com/${PUBLIC_REPOSITORY.organization}/${PUBLIC_REPOSITORY.repository}`;
  return { advance() { current = "2".repeat(40); }, async fetcher(url: string) {
    if (url.startsWith("https://api.github.com/")) return JSON.stringify({ sha: current });
    if (url.endsWith("/canon_index.yaml")) return JSON.stringify(baseIndexObject());
    for (const rev of ["1".repeat(40), "2".repeat(40)]) {
      if (url === `${raw}/${rev}/canon/terminology.md`) return `Invented ${rev[0]} 🌳\r\n`.repeat(2000);
    }
    throw new Error("Unexpected fixture request");
  } };
}
async function connect(origin: string) {
  const client = new Client({ name: "local-http-check", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`)));
  return client;
}
async function call(client: Client, name: string, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw new Error(result.content.map(c => "text" in c ? c.text : "").join("\n"));
  return JSON.parse((result.content[0] as { text: string }).text);
}
function statusWithHost(origin: string, host: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const req = request(new URL("/healthz", origin), { headers: { host } }, res => {
      res.resume(); resolve(res.statusCode);
    });
    req.on("error", reject); req.end();
  });
}

it("serves actual HTTP MCP requests with one coherent selection across connections", async () => {
  const f = fixture(), server = await startAssessmentHttp({ fetcher: f.fetcher });
  const a = await connect(server.origin), b = await connect(server.origin);
  try {
    const old = await call(a, "start_canon_assessment"); f.advance();
    const fresh = await call(b, "start_canon_assessment");
    expect(old.revision).toBe("1".repeat(40)); expect(fresh.revision).toBe("2".repeat(40));
    let next: number | null = 1, text = "";
    while (next !== null) {
      const response = await call(b, "read_canon_sections", { selection_id: old.selection_id,
        entry_id: "terminology", first_section: next, section_count: 3 });
      expect(response.revision).toBe(old.revision);
      expect(response.entry.status).toBe("draft_for_scientific_review");
      for (const section of response.sections) text += section.text;
      next = response.next_section;
    }
    expect(text).toBe("Invented 1 🌳\r\n".repeat(2000));
    await expect(call(a, "read_canon_sections", { selection_id: old.selection_id,
      entry_id: "unindexed", first_section: 1 })).rejects.toThrow("Unknown canon entry");
    const invalid = await a.callTool({ name: "start_canon_assessment", arguments: { paper: "not accepted" } });
    expect(invalid.isError).toBe(true);
  } finally { await a.close(); await b.close(); await server.close(); }
});

it("rejects arbitrary routes, uploads, bad hosts/origins and oversized protocol bodies", async () => {
  const f = fixture(), server = await startAssessmentHttp({ fetcher: f.fetcher });
  try {
    const health = await (await fetch(`${server.origin}/healthz`)).json();
    expect(health.scientific_approval).toBe(false); expect(health.paper_uploads).toBe(false);
    for (const path of ["/.git/config", "/sources/private.md", "/mcp?url=https://example.com"]) {
      expect((await fetch(server.origin + path)).status).toBe(404);
    }
    expect((await fetch(`${server.origin}/upload`, { method: "POST", body: "invented paper" })).status).toBe(404);
    expect(await statusWithHost(server.origin, "untrusted.invalid")).toBe(403);
    expect((await fetch(`${server.origin}/healthz`, { headers: { origin: "https://untrusted.invalid" } })).status).toBe(403);
    expect((await fetch(`${server.origin}/mcp`, { method: "POST", body: "x".repeat(16385) })).status).toBe(413);
  } finally { await server.close(); }
});

it("fails visibly on a lost selection after restart instead of selecting newer content", async () => {
  const f = fixture(), first = await startAssessmentHttp({ fetcher: f.fetcher });
  const a = await connect(first.origin); const selected = await call(a, "start_canon_assessment");
  await a.close(); await first.close(); f.advance();
  const second = await startAssessmentHttp({ fetcher: f.fetcher }), b = await connect(second.origin);
  try {
    await expect(call(b, "read_canon_sections", { selection_id: selected.selection_id,
      entry_id: "terminology", first_section: 1 })).rejects.toThrow("Unknown or lost selection");
  } finally { await b.close(); await second.close(); }
});
