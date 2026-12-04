/** Minimal request log for the public connector.
 *
 * One JSON line per event on stdout: timestamp, event and, for tool calls, the
 * tool name. Nothing else: no arguments, prompts, paper or workflow text, error
 * messages, tokens, IP addresses or other identifiers of the caller.
 */

export type AuditWriter = (line: string) => void;

const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/;
const RPC_METHOD = /^[a-z][a-z/_]{0,63}$/;
const UNKNOWN = "[unrecognised]";

export type AuditEvent =
  | { event: "tool_call"; tool: unknown }
  | { event: "rpc"; method: unknown }
  | { event: "access_denied" };

export class AuditLog {
  constructor(private readonly write: AuditWriter = line => process.stdout.write(line + "\n"),
              private readonly now: () => Date = () => new Date()) {}

  record(input: AuditEvent) {
    const line: Record<string, string> = { ts: this.now().toISOString(), event: input.event };
    if (input.event === "tool_call") line.tool = typeof input.tool === "string" && TOOL_NAME.test(input.tool) ? input.tool : UNKNOWN;
    if (input.event === "rpc") line.method = typeof input.method === "string" && RPC_METHOD.test(input.method) ? input.method : UNKNOWN;
    this.write(JSON.stringify(line));
  }
}

/** One line per JSON-RPC message in a request body. */
export function recordRequests(audit: AuditLog, body: unknown) {
  for (const message of Array.isArray(body) ? body.slice(0, 32) : [body]) {
    if (!message || typeof message !== "object" || typeof (message as { method?: unknown }).method !== "string") continue;
    const { method, params } = message as { method: string; params?: { name?: unknown } };
    if (method === "tools/call") audit.record({ event: "tool_call", tool: params?.name });
    else audit.record({ event: "rpc", method });
  }
}
