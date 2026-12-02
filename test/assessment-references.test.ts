import { describe, expect, it } from "vitest";
import { startCanonAssessment } from "../src/assessment-references.js";
import { baseIndexObject } from "./fixtures.js";

const repo = { organization: "welfare-footprint-institute", repository: "wfi-scientific-canon-public", branch: "main" };
const raw = `https://raw.githubusercontent.com/${repo.organization}/${repo.repository}`;
const api = `https://api.github.com/repos/${repo.organization}/${repo.repository}/commits/main`;
const one = "1".repeat(40), two = "2".repeat(40);

function fixture() {
  let head = one;
  const calls: string[] = [];
  const index = baseIndexObject();
  const fetcher = async (url: string) => {
    calls.push(url);
    if (url === api) return JSON.stringify({ sha: head });
    if (url === `${raw}/${one}/canon_index.yaml` || url === `${raw}/${two}/canon_index.yaml`) return JSON.stringify(index);
    if (url === `${raw}/${one}/canon/terminology.md`) return "First invented text.\r\n";
    if (url === `${raw}/${two}/canon/terminology.md`) return "Second invented text.\n";
    throw new Error("Unavailable fixture; no substitute");
  };
  return { calls, index, fetcher, advance: () => { head = two; } };
}

describe("assessment-scoped existing CanonClient", () => {
  it("keeps an existing assessment coherent while a new one selects the changed head", async () => {
    const f = fixture();
    const first = await startCanonAssessment({ repository: repo, fetcher: f.fetcher });
    expect((await first.read("terminology")).content).toBe("First invented text.\r\n");
    f.advance();
    const second = await startCanonAssessment({ repository: repo, fetcher: f.fetcher });
    expect((await second.read("terminology")).content).toBe("Second invented text.\n");
    expect((await first.read("terminology")).content).toBe("First invented text.\r\n");
    expect(f.calls.filter((x) => x === api)).toHaveLength(2);
    expect(f.calls.some((x) => x.startsWith(`${raw}/main/`))).toBe(false);
  });
  it("records actual source identity/text and preserves review labels without claiming approval", async () => {
    const f = fixture();
    const refs = await startCanonAssessment({ repository: repo, fetcher: f.fetcher, now: () => new Date("2026-11-25T10:00:00Z") });
    const read = await refs.read("terminology");
    expect(read.entry.status).toBe("draft_for_scientific_review");
    expect(read.scientific_approval).toBe("not_established");
    expect(read.received_utf8_bytes).toBe(22);
    expect(read.received_text_sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(refs.selection().selected_at_utc).toBe("2026-11-25T10:00:00.000Z");
    expect(refs.indexSource().text).toBe(JSON.stringify(f.index));
    const exposed = await refs.entries(); exposed[0].path = "unindexed.md";
    expect((await refs.read("terminology")).source_url).toBe(`${raw}/${one}/canon/terminology.md`);
  });
  it("does not fetch hidden or unindexed entry IDs", async () => {
    const f = fixture(); f.index.entries[0].ai_accessible = false;
    const refs = await startCanonAssessment({ repository: repo, fetcher: f.fetcher });
    await expect(refs.read("terminology")).rejects.toThrow("Unknown canon entry");
    await expect(refs.read("../secrets")).rejects.toThrow("Unknown canon entry");
    expect(f.calls).toHaveLength(2);
  });
  it("fails on unresolved head or absent source rather than using model/cache alternatives", async () => {
    await expect(startCanonAssessment({ repository: repo, fetcher: async () => '{"sha":"main"}' })).rejects.toThrow("could not be resolved");
    const f = fixture(); const refs = await startCanonAssessment({ repository: repo, fetcher: f.fetcher });
    await expect(refs.read("missing")).rejects.toThrow("Unknown canon entry");
    const broken = await startCanonAssessment({ repository: repo, fetcher: async (url) => {
      if (url.endsWith("terminology.md")) throw new Error("HTTP 404");
      return f.fetcher(url);
    } });
    await expect(broken.read("terminology")).rejects.toThrow("HTTP 404");
  });
  it("rejects cross-repository index bindings and noncanonical source paths", async () => {
    for (const change of ["repo", "path"]) {
      const f = fixture();
      if (change === "repo") f.index.source_repository.repository = "other";
      else f.index.entries[0].path = "canon/terminology.md?other=1";
      await expect(startCanonAssessment({ repository: repo, fetcher: f.fetcher })).rejects.toThrow();
      expect(f.calls).toHaveLength(2);
    }
  });
});
