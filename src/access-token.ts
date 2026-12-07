/** Optional abuse control: a shared access token for /mcp.
 *
 * Off unless WFI_CONNECTOR_TOKENS is set. Holds up to two tokens so one can be
 * rotated without downtime (add the new one, switch the Claude connector header,
 * remove the old one). Tokens live only in a Railway secret; only their SHA-256
 * digests are kept in memory, comparison is constant-time, and tokens are never
 * logged or echoed in errors.
 */
import { createHash, timingSafeEqual } from "node:crypto";

const TOKEN = /^[A-Za-z0-9_-]{32,256}$/;
const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

export class ConnectorAccess {
  private readonly digests: Buffer[];

  constructor(tokens: readonly string[]) {
    if (tokens.length < 1 || tokens.length > 2) throw new Error("WFI_CONNECTOR_TOKENS must hold one or two tokens");
    if (!tokens.every(t => TOKEN.test(t))) {
      throw new Error("WFI_CONNECTOR_TOKENS entries must be 32-256 characters of A-Z, a-z, 0-9, '-' or '_'");
    }
    this.digests = tokens.map(digest);
  }

  static fromEnvironment(env: Record<string, string | undefined>): ConnectorAccess | undefined {
    const raw = (env.WFI_CONNECTOR_TOKENS ?? "").trim();
    return raw ? new ConnectorAccess(raw.split(",").map(t => t.trim()).filter(Boolean)) : undefined;
  }

  /** True when the Authorization header carries one of the configured tokens. */
  allows(authorization: string | undefined): boolean {
    const match = /^Bearer ([A-Za-z0-9_-]{1,256})$/.exec(authorization ?? "");
    if (!match) return false;
    const presented = digest(match[1]);
    let ok = false;
    for (const expected of this.digests) ok = timingSafeEqual(presented, expected) || ok; // check every token
    return ok;
  }
}
