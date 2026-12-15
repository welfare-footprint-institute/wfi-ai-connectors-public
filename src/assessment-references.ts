/** Assessment-scoped references over the existing CanonClient.
 * No paper content, credentials, scientific judgments or fallback sources.
 * Call start once per assessment; retain the resulting object for its reads.
 */
import { createHash } from "node:crypto";
import { CanonClient, parseIndex, type CanonIndex } from "./canon-index.js";
import type { Fetcher } from "./fetch-canon.js";
import { buildRawUrl } from "./validation.js";

export interface PublicationRepository {
  organization: string;
  repository: string;
  branch: string;
}

function digest(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function repositoryUrls(repo: PublicationRepository) {
  for (const value of [repo.organization, repo.repository]) {
    if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(value) || value.includes("..")) {
      throw new Error("Invalid configured publication repository");
    }
  }
  if (!repo.branch || repo.branch.length > 200 || /[\x00-\x20\\?#]/.test(repo.branch)) {
    throw new Error("Invalid configured publication branch");
  }
  const base = `${repo.organization}/${repo.repository}`;
  return {
    api: `https://api.github.com/repos/${base}/commits/${encodeURIComponent(repo.branch)}`,
    raw: `https://raw.githubusercontent.com/${base}`,
  };
}

/** The fetcher must be bounded HTTPS with NO mutable-URL cache on start.
 * Production transport supplies it; tests inject exact synthetic responses.
 */
export async function startCanonAssessment(opts: {
  repository: PublicationRepository;
  fetcher: Fetcher;
  now?: () => Date;
}): Promise<AssessmentReferences> {
  const repo = { ...opts.repository };
  const urls = repositoryUrls(repo);
  const resolved: unknown = JSON.parse(await opts.fetcher(urls.api));
  const revision = (resolved as { sha?: unknown } | null)?.sha;
  if (typeof revision !== "string" || !/^[a-f0-9]{40}$/.test(revision)) {
    throw new Error("Published revision could not be resolved; no content substituted");
  }
  const rawBase = `${urls.raw}/${revision}`;
  const indexUrl = `${rawBase}/canon_index.yaml`;
  const indexText = await opts.fetcher(indexUrl);
  const index = parseIndex(indexText);
  const source = index.source_repository;
  if (source.organization !== repo.organization || source.repository !== repo.repository ||
      source.branch !== repo.branch ||
      source.raw_base_url.replace(/\/+$/, "") !== `${urls.raw}/${repo.branch}`) {
    throw new Error("Index source differs from configured publication repository");
  }
  // Reject URL query/fragment/encoding tricks in this assessment route. Existing
  // path validation still runs through parseIndex and CanonClient.
  for (const entry of index.entries) {
    const url = new URL(buildRawUrl(rawBase, entry.path));
    if (url.href !== `${rawBase}/${entry.path}` || /[%?#]/.test(entry.path)) {
      throw new Error("Noncanonical indexed source path");
    }
  }
  const bound: CanonIndex = {
    ...index,
    source_repository: { ...source, branch: revision, raw_base_url: rawBase },
  };
  // The original index bytes and review labels are retained. Only delivery URLs
  // are rebound internally; nothing is written back to the Canon repository.
  const boundText = JSON.stringify(bound); // JSON is also valid YAML.
  const client = new CanonClient({
    indexUrl,
    fetcher: async (url) => url === indexUrl ? boundText : opts.fetcher(url),
    cacheTtlMs: Infinity,
  });
  await client.getIndex();
  return new AssessmentReferences(client, {
    revision, index_url: indexUrl, index_utf8_bytes: Buffer.byteLength(indexText, "utf8"),
    index_received_text_sha256: digest(indexText),
    selected_at_utc: (opts.now ?? (() => new Date()))().toISOString(),
    repository: repo,
  }, indexText);
}

export class AssessmentReferences {
  constructor(
    private readonly client: CanonClient,
    private readonly identity: {
      revision: string; index_url: string; index_utf8_bytes: number;
      index_received_text_sha256: string; selected_at_utc: string;
      repository: PublicationRepository;
    },
    private readonly indexText: string,
  ) {}

  selection() {
    return structuredClone(this.identity);
  }

  indexSource() {
    return { ...this.selection(), text: this.indexText };
  }

  async entries() {
    return structuredClone(await this.client.listEntries());
  }

  async catalogue() {
    // CanonClient already applies its AI-accessibility filter to entries and bundles.
    return structuredClone(await this.client.getIndex());
  }

  async describe(id: string) {
    return { ...structuredClone(await this.client.getEntry(id, false)), revision: this.identity.revision,
      scientific_approval: "not_established", limits: "Metadata only; source retrieval/inspection is not established." };
  }

  async read(id: string) {
    const result = await this.client.getEntry(id, true);
    const text = result.content!;
    return {
      ...structuredClone(result), revision: this.identity.revision,
      retrieved_at_utc: new Date().toISOString(),
      received_utf8_bytes: Buffer.byteLength(text, "utf8"),
      received_text_sha256: digest(text),
      scientific_approval: "not_established",
      limits: "Digest describes returned UTF-8 text, not an independent raw-byte or scientific verification.",
    };
  }
}
