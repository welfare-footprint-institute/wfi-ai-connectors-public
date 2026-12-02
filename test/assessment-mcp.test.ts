import { expect, it } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AssessmentReferenceSessions, registerAssessmentReferenceTools } from "../src/assessment-mcp.js";
import { baseIndexObject } from "./fixtures.js";

const repository = { organization: "welfare-footprint-institute", repository: "wfi-scientific-canon-public", branch: "main" };
const raw = `https://raw.githubusercontent.com/${repository.organization}/${repository.repository}`;
const first = "1".repeat(40), second = "2".repeat(40);
function fixture() {
  let revision = first;
  const bodies = new Map([[first, "Invented source 🌳 — UTF-8.\r\n".repeat(50)], [second, "Changed invented source.\n"]]);
  const fetcher = async (url: string) => {
    if (url.startsWith("https://api.github.com/")) return JSON.stringify({ sha: revision });
    if (url === `${raw}/${first}/canon_index.yaml` || url === `${raw}/${second}/canon_index.yaml`) return JSON.stringify(baseIndexObject());
    for (const [rev, text] of bodies) if (url === `${raw}/${rev}/canon/terminology.md`) return text;
    throw new Error("Fixture unavailable");
  };
  return { fetcher, bodies, advance: () => { revision = second; } };
}
const payload = (r: any) => JSON.parse(r.content[0].text);

it("uses actual MCP tool calls to retain selection and reconstruct every source byte", async () => {
  const f = fixture();
  const sessions = new AssessmentReferenceSessions({ repository, fetcher: f.fetcher, sectionBytes: 128 });
  const server = new McpServer({ name: "synthetic integration test", version: "0.1.0" });
  registerAssessmentReferenceTools(server, sessions);
  const client = new Client({ name: "test", version: "0.1.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b); await client.connect(a);
  try {
    const unwanted: any = await client.callTool({ name: "start_canon_assessment", arguments: { paper: "Invented extra payload must be rejected" } });
    expect(unwanted.isError).toBe(true);
    const old = payload(await client.callTool({ name: "start_canon_assessment", arguments: {} }));
    f.advance();
    const fresh = payload(await client.callTool({ name: "start_canon_assessment", arguments: {} }));
    expect(old.revision).toBe(first); expect(fresh.revision).toBe(second);
    let request: any = { tool: "read_canon_sections", arguments: {
      selection_id: old.selection_id, entry_id: "terminology", first_section: 1, section_count: 2,
    } }, reconstructed = "", calls = 0;
    while (request !== null) {
      const r: any = payload(await client.callTool({ name: request.tool, arguments: request.arguments }));
      calls++;
      expect(r.entry.status).toBe("draft_for_scientific_review");
      expect(r.revision).toBe(first); expect(r.scientific_approval).toBe("not_established");
      expect(r.selection).toMatchObject({ revision: old.revision, selected_at_utc: old.selected_at_utc,
        index_url: old.index_url, index_received_text_sha256: old.index_received_text_sha256 });
      expect(r.prepared_source_sections).toEqual({ terminology: r.total_sections });
      expect(r.sections.length).toBeLessThanOrEqual(3);
      for (const part of r.sections) {
        expect(Buffer.byteLength(part.text)).toBeLessThanOrEqual(128);
        expect(part.text).not.toContain("\ufffd"); reconstructed += part.text;
      }
      expect(r.next_read?.arguments.first_section ?? null).toBe(r.next_section);
      if (r.next_read) {
        expect(r.next_read.arguments.selection_id).toBe(old.selection_id);
        expect(r.next_read.arguments.entry_id).toBe("terminology");
        expect(r.next_read.arguments.section_count).toBe(2);
      }
      request = r.next_read;
    }
    expect(calls).toBeGreaterThan(1);
    expect(Buffer.from(reconstructed)).toEqual(Buffer.from(f.bodies.get(first)!));
    const bad: any = await client.callTool({ name: "read_canon_sections", arguments: {
      selection_id: old.selection_id, entry_id: "terminology", first_section: 99999, section_count: 1,
    } });
    expect(bad.isError).toBe(true); expect(bad.content[0].text).toContain("no content substituted");
  } finally { await client.close(); await server.close(); }
});

it("repeats original selection metadata and earlier prepared totals without claiming inspection", async () => {
  const f = fixture();
  const fetcher = async (url: string) => {
    if (url.endsWith("/canon_index.yaml")) {
      const index = baseIndexObject();
      index.entries.push({ ...index.entries[0], id: "other", path: "other.md" });
      return JSON.stringify(index);
    }
    if (url === `${raw}/${first}/other.md`) return "Another invented source.";
    return f.fetcher(url);
  };
  const sessions = new AssessmentReferenceSessions({ repository, fetcher, sectionBytes: 128 });
  const old = await sessions.start();
  // Read only one range of the first, longer entry. Knowing its total must
  // never turn that partial request into a claim of complete inspection.
  const partial = await sessions.read({ selection_id: old.selection_id, entry_id: "terminology",
    first_section: 1, section_count: 1 });
  expect(partial.next_section).not.toBeNull();
  f.advance();
  const later = await sessions.read({ selection_id: old.selection_id, entry_id: "other",
    first_section: 1, section_count: 1 });
  expect(later.selection).toMatchObject({ revision: first, selected_at_utc: old.selected_at_utc,
    index_url: old.index_url, index_received_text_sha256: old.index_received_text_sha256 });
  expect(later.prepared_source_sections).toEqual({ terminology: partial.total_sections, other: 1 });
  expect(later.prepared_source_sections_note).toContain("Not read receipts");
  expect(later.sections.map(s => s.text)).toEqual(["Another invented source."]);
});

it("keeps bounded selections and refuses lost/unknown handles without reselection", async () => {
  const f = fixture();
  const sessions = new AssessmentReferenceSessions({ repository, fetcher: f.fetcher, maxSelections: 1 });
  const old = await sessions.start();
  await expect(sessions.start()).rejects.toThrow("capacity");
  await expect(sessions.read({ selection_id: "lost", entry_id: "terminology", first_section: 1, section_count: 1 })).rejects.toThrow("Unknown or lost");
  expect((await sessions.read({ selection_id: old.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 })).revision).toBe(first);
});

it("admits only the configured number of concurrent assessment starts", async () => {
  const f = fixture();
  const sessions = new AssessmentReferenceSessions({ repository, fetcher: f.fetcher, maxSelections: 1 });
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => sessions.start()));
  const accepted = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  expect(accepted).toHaveLength(1);
  const rejected = results.filter(result => result.status === "rejected");
  expect(rejected).toHaveLength(9);
  for (const result of rejected) expect(String(result.reason)).toContain("capacity reached");
  f.advance();
  await expect(sessions.start()).rejects.toThrow("capacity");
  expect((await sessions.read({ selection_id: accepted[0].selection_id, entry_id: "terminology",
    first_section: 1, section_count: 1 })).revision).toBe(first);
});

it("returns indexed dependency groupings without exposing AI-hidden entries", async () => {
  const f = fixture();
  const fetcher = async (url: string) => {
    if (!url.endsWith("/canon_index.yaml")) return f.fetcher(url);
    const index = baseIndexObject();
    index.entries.push({ ...index.entries[0], id: "hidden", path: "hidden.md", ai_accessible: false });
    index.bundles[0].entry_ids.push("hidden");
    index.access_policy = { default: "read_only" };
    return JSON.stringify(index);
  };
  const selected = await new AssessmentReferenceSessions({ repository, fetcher }).start();
  expect(selected.entries.map(e => e.id)).toEqual(["terminology"]);
  expect(selected.catalogue.bundles[0].entry_ids).toEqual(["terminology"]);
  expect(selected.catalogue.access_policy).toEqual({ default: "read_only" });
});

it("does not fill unavailable or unindexed source content and rejects invalid ranges", async () => {
  const f = fixture(); const sessions = new AssessmentReferenceSessions({ repository, fetcher: f.fetcher });
  const selected = await sessions.start();
  for (const entry_id of ["hidden", "../secrets"]) {
    await expect(sessions.read({ selection_id: selected.selection_id, entry_id, first_section: 1, section_count: 1 })).rejects.toThrow("Unknown canon entry");
  }
  await expect(sessions.read({ selection_id: selected.selection_id, entry_id: "terminology", first_section: 1, section_count: 4 })).rejects.toThrow("at most three");
  f.bodies.set(first, " ");
  await expect(sessions.read({ selection_id: selected.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 })).rejects.toThrow("Empty source");
  f.bodies.set(first, "late replacement");
  await expect(sessions.read({ selection_id: selected.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 })).rejects.toThrow("Empty source");
});

it("rejects oversized source text before returning or caching a partial source", async () => {
  const f = fixture(); f.bodies.set(first, "x".repeat(500001));
  const sessions = new AssessmentReferenceSessions({ repository, fetcher: f.fetcher });
  const selected = await sessions.start();
  await expect(sessions.read({ selection_id: selected.selection_id, entry_id: "terminology", first_section: 1, section_count: 1 })).rejects.toThrow("capacity exceeded");
});
