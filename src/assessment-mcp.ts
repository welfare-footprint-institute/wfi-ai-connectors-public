/** Read-only MCP integration over the existing assessment-scoped CanonClient.
 * Prototype process-local selections; no paper payload, accounts or publication.
 */
import { randomUUID, createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { startCanonAssessment, type AssessmentReferences, type PublicationRepository } from "./assessment-references.js";
import type { Fetcher } from "./fetch-canon.js";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

function sections(text: string, limit: number): string[] {
  const result: string[] = [];
  let part = "", size = 0;
  for (const character of text) {
    const bytes = Buffer.byteLength(character, "utf8");
    if (size + bytes > limit) { result.push(part); part = ""; size = 0; }
    part += character; size += bytes;
  }
  if (part) result.push(part);
  return result;
}

type Source = Awaited<ReturnType<AssessmentReferences["read"]>>;
type CachedSource = { metadata: Omit<Source, "content">; parts: string[] };

type Selection = ReturnType<AssessmentReferences["selection"]>;
type Snapshot = {
  references: AssessmentReferences;
  allowedIds: Set<string>;
  sources: Map<string, Promise<CachedSource>>;
  users: number;
  bytes: number;
};

// Keep the old bound on expensive concurrent starts and distinct publications.
// Each lightweight handle still has its own identity, expiry and prepared totals.
const MAX_STARTS = 32;
const MAX_SNAPSHOTS = 32;

/** Keep one manager across the transport's requests. IDs are bounded lookup
 * handles, NOT authentication. Use only with public references. Restart loses
 * selections and must fail visibly; durable/resume/auth policies are not built.
 */
export class AssessmentReferenceSessions {
  private readonly snapshots = new Map<string, Snapshot>();
  private readonly selected = new Map<string, {
    identity: Selection; snapshot: Snapshot; sources: Map<string, Promise<CachedSource>>;
    preparedSourceSections: Map<string, number>; lastUsed: number; reading: number;
  }>();
  private cachedBytes = 0;
  private starting = 0;
  private readonly sectionBytes: number;
  private readonly maxSelections: number;
  private readonly idleMs: number;
  private readonly now: () => number;

  constructor(private readonly opts: {
    repository: PublicationRepository; fetcher: Fetcher;
    sectionBytes?: number; maxSelections?: number;
    /** A selection unused for this long is released when capacity is needed (default 8 hours). */
    idleMs?: number; clock?: () => number;
  }) {
    this.sectionBytes = opts.sectionBytes ?? 8000;
    this.maxSelections = opts.maxSelections ?? 128;
    this.idleMs = opts.idleMs ?? 8 * 60 * 60 * 1000;
    this.now = opts.clock ?? Date.now;
    if (!Number.isInteger(this.sectionBytes) || this.sectionBytes < 128 || this.sectionBytes > 32768 ||
        !Number.isInteger(this.maxSelections) || this.maxSelections < 1 || this.maxSelections > 256 ||
        !Number.isInteger(this.idleMs) || this.idleMs < 60 * 1000 || this.idleMs > 7 * 24 * 60 * 60 * 1000) {
      throw new Error("Invalid assessment service bounds");
    }
  }

  /** Releases selections nobody has used for idleMs. Active selections are never replaced. */
  private releaseIdle() {
    const cutoff = this.now() - this.idleMs;
    for (const [id, state] of this.selected) {
      if (state.reading !== 0 || state.lastUsed > cutoff) continue;
      this.selected.delete(id);
      if (--state.snapshot.users === 0) {
        this.snapshots.delete(state.identity.index_url);
        this.cachedBytes -= state.snapshot.bytes;
      }
    }
  }

  async start() {
    this.releaseIdle();
    if (this.starting >= MAX_STARTS || this.selected.size + this.starting >= this.maxSelections) {
      throw new Error("Selection capacity reached; no existing selection replaced");
    }
    // Reserve before the first fetch: rejected concurrent requests must not
    // consume upstream quota. Every failed attempt releases its reservation.
    this.starting++;
    try {
      const references = await startCanonAssessment(this.opts);
      const id = randomUUID();
      const { entries, bundles, access_policy, schema_version, index_id, title, description } = await references.catalogue();
      this.releaseIdle();
      // Resolve main and validate the index afresh for EVERY new assessment.
      // No await between checking a revision and attaching this handle to it.
      const identity = references.selection();
      let snapshot = this.snapshots.get(identity.index_url);
      if (!snapshot) {
        if (this.snapshots.size >= MAX_SNAPSHOTS) throw new Error("Reference snapshot capacity reached; no revision substituted");
        snapshot = { references, allowedIds: new Set(entries.map(e => e.id)), sources: new Map(), users: 0, bytes: 0 };
        this.snapshots.set(identity.index_url, snapshot);
      } else if (snapshot.references.selection().index_received_text_sha256 !== identity.index_received_text_sha256) {
        throw new Error("Published index changed at a fixed revision; no content substituted");
      }
      snapshot.users++;
      this.selected.set(id, { identity, snapshot, sources: new Map(),
        preparedSourceSections: new Map(), lastUsed: this.now(), reading: 0 });
      return {
        selection_id: id, ...references.selection(), entries,
        catalogue: { schema_version, index_id, title, description, access_policy, bundles },
        catalogue_note: "Validated AI-accessible index view; hidden entries are filtered from bundles. The index digest identifies the original received index text, not this JSON view. Indexed grouping is not proof of complete scientific dependencies.",
        selection_lifetime: `this server process, released after ${Math.round(this.idleMs / 3600000 * 10) / 10} hours without use; no silent recovery or reference reselection`,
        scientific_approval: "not_established",
      };
    } finally {
      this.starting--;
    }
  }

  private source(snapshot: Snapshot, entryId: string): Promise<CachedSource> {
    const existing = snapshot.sources.get(entryId);
    if (existing) return existing;
    const pending = snapshot.references.read(entryId).then(({ content, ...metadata }) => {
      if (!content?.trim()) throw new Error("Empty source unavailable; no content substituted");
      const size = Buffer.byteLength(content, "utf8");
      if (size > 500000 || this.cachedBytes + size > 16 * 1024 * 1024) {
        throw new Error("Reference content capacity exceeded; no content substituted");
      }
      const parts = sections(content, this.sectionBytes);
      this.cachedBytes += size;
      snapshot.bytes += size;
      return { metadata, parts };
    }).catch(error => {
      // Only selections that actually tried this read retain its failure.
      snapshot.sources.delete(entryId);
      throw error;
    });
    snapshot.sources.set(entryId, pending);
    return pending;
  }

  async read(input: { selection_id: string; entry_id: string; first_section: number; section_count: number }) {
    this.releaseIdle();
    const state = this.selected.get(input.selection_id);
    if (!state) throw new Error("Unknown or lost selection; no content substituted");
    if (!Number.isInteger(input.first_section) || input.first_section < 1 ||
        !Number.isInteger(input.section_count) || input.section_count < 1 || input.section_count > 3) {
      throw new Error("Invalid section range; at most three sections per call");
    }
    if (!state.snapshot.allowedIds.has(input.entry_id)) throw new Error("Unknown canon entry; no content substituted");
    // Keep an admitted read alive across its asynchronous fetch. Completion,
    // rather than admission, refreshes idle lifetime only for valid content.
    state.reading++;
    try {
      let source = state.sources.get(input.entry_id);
      if (!source) {
        source = this.source(state.snapshot, input.entry_id);
        // A failure remains a failure for this selection, not an automatic retry.
        state.sources.set(input.entry_id, source);
      }
      const { metadata, parts } = await source;
      if (input.first_section > parts.length) throw new Error("Missing section; no content substituted");
      // Failed fetches and out-of-range reads must not refresh idle lifetime.
      state.preparedSourceSections.set(input.entry_id, parts.length);
      state.lastUsed = this.now();
      const end = Math.min(parts.length, input.first_section + input.section_count - 1);
      const next = end < parts.length ? end + 1 : null;
      return {
        selection_id: input.selection_id, ...structuredClone(metadata),
        selection: structuredClone(state.identity),
        prepared_source_sections: Object.fromEntries(state.preparedSourceSections),
        prepared_source_sections_note: "Section totals for sources already prepared by this service in this selection. Not read receipts or proof the client received or inspected those sections. Use the actual inspection checklist separately.",
        total_sections: parts.length, next_section: next,
        next_read: next === null ? null : { tool: "read_canon_sections", arguments: {
          selection_id: input.selection_id, entry_id: input.entry_id,
          first_section: next, section_count: input.section_count,
        } },
        sections: parts.slice(input.first_section - 1, end).map((text, i) => ({
          number: input.first_section + i, text,
          received_utf8_bytes: Buffer.byteLength(text, "utf8"), received_text_sha256: sha(text),
        })),
        coverage_note: "This response contains only the numbered sections shown. Sections are UTF-8 byte-bounded and may end mid-word or mid-paragraph; that boundary alone is not a retrieval failure. Inspect each response separately and follow next_read until null. A missing different reference does not prevent finishing this source. Null ends this source's range, not the assessment's required-source checklist. A range request does not prove earlier ranges were read. The source digest is service-computed, not proof the agent read the full source.",
      };
    } finally {
      state.reading--;
    }
  }
}

export function registerAssessmentReferenceTools(server: McpServer, sessions: AssessmentReferenceSessions) {
  const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
  const wrap = (run: () => Promise<unknown>) => run().then(
    result => ({ content: [{ type: "text" as const, text: JSON.stringify(result) }] }),
    error => ({ isError: true, content: [{ type: "text" as const,
      text: error instanceof Error ? error.message : "Reference access failed; no content substituted" }] }),
  );
  server.registerTool("start_canon_assessment", {
    description: "Select the current published WFI reference revision once for a new assessment. Retain selection_id. No paper data accepted; no scientific approval implied.",
    inputSchema: z.object({}).strict(), annotations,
  }, async () => wrap(() => sessions.start()));
  server.registerTool("read_canon_sections", {
    description: "Read bounded text sections of an indexed source using the retained selection_id. Start at section 1; inspect each response and follow next_read (or next_section) until null. Byte boundaries can split words; continue rather than treating that as truncation. Finish all available required sources even when another role is absent. Track actual coverage. Review status is preserved; missing content fails without substitution.",
    inputSchema: z.object({ selection_id: z.string().uuid(), entry_id: z.string().min(1).max(200),
      first_section: z.number().int().positive(), section_count: z.number().int().min(1).max(3).default(3) }).strict(),
    annotations,
  }, async input => wrap(() => sessions.read(input)));
}
