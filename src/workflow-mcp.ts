/** Optional workflow delivery from an explicitly staged catalogue.
 * No paper input/storage, source discovery, installation, or scientific approval.
 */
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AssessmentReferenceSessions } from "./assessment-mcp.js";

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hash = z.string().regex(/^[a-f0-9]{64}$/);
// Manifest keys only: relative package paths, never filesystem access.
const fileName = z.string().max(250).regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9][A-Za-z0-9_.-]*)*$/);
const fileSchema = z.object({ text: z.string().max(500000), bytes: z.number().int().positive().max(500000), sha256: hash }).strict();
const workflowSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,79}$/),
  name: z.string().min(1).max(150), description: z.string().min(1).max(1000),
  package_id: z.string().min(1).max(150), package_version: z.string().min(1).max(150),
  archive_sha256: hash,
  files: z.record(fileName, fileSchema),
}).strict();

/** Bounded chunks avoid the OS per-environment-variable limit for a portfolio. */
export function workflowCatalogueFromEnvironment(env: Record<string, string | undefined>): WorkflowCatalogue | undefined {
  const key = "WFI_WORKFLOW_CATALOGUE_GZIP_BASE64";
  const parts: string[] = [];
  let gap = false;
  for (let i = 1; i <= 8; i++) {
    const part = env[i === 1 ? key : `${key}_${i}`];
    if (part === undefined) { gap = true; continue; }
    if (gap || part.length < 1 || part.length > 100000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(part)) {
      throw new Error("Invalid workflow catalogue configuration");
    }
    parts.push(part);
  }
  if (!parts.length) return undefined;
  const data = parts.join("");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new Error("Invalid workflow catalogue configuration");
  return new WorkflowCatalogue(JSON.parse(gunzipSync(Buffer.from(data, "base64"),
    { maxOutputLength: 6 * 1024 * 1024 }).toString("utf8")));
}
const schema = z.object({ schema_version: z.literal("wfi.workflow-catalogue/0.1"),
  workflows: z.array(workflowSchema).min(1).max(32) }).strict();

export class WorkflowCatalogue {
  private readonly items = new Map<string, z.infer<typeof workflowSchema> & { workflow_digest: string }>();
  constructor(input: unknown) {
    const catalogue = schema.parse(input);
    let total = 0;
    for (const original of catalogue.workflows) {
      if (this.items.has(original.id) || Object.keys(original.files).length < 1 || Object.keys(original.files).length > 32) {
        throw new Error("Invalid workflow catalogue membership");
      }
      const files = Object.fromEntries(Object.entries(original.files).sort(([a], [b]) => a.localeCompare(b)));
      for (const file of Object.values(files)) {
        const bytes = Buffer.byteLength(file.text, "utf8"); total += bytes;
        if (file.bytes !== bytes || digest(file.text) !== file.sha256 || total > 4 * 1024 * 1024) {
          throw new Error("Invalid workflow content identity or size");
        }
      }
      const item = { ...original, files };
      this.items.set(item.id, { ...item, workflow_digest: digest(JSON.stringify(item)) });
    }
  }
  list() {
    const workflows = [...this.items.values()].map(({ files, ...item }) => item);
    return { workflows,
      menu: workflows.map((item, index) => `${index + 1}. ${item.name} — ${item.description}`).join("\n"),
      next_step: "Show the entire numbered menu with names and descriptions now, then ask which tool the person wants. They may reply with its number or name. Do not start a workflow or select Canon until they choose. Do not replace the menu with a question asking them to name a workflow.",
      status: "experimental_invited_testing", scientific_approval: false,
      installation: "One WFI connection. Choose a workflow for each new assessment; no module ZIP or saved project instructions required for this route." };
  }
  start(id: string) {
    const item = this.items.get(id);
    if (!item) throw new Error("Workflow unavailable; no substitute selected");
    const { files, ...metadata } = item;
    return { ...metadata, scientific_approval: false,
      files: Object.fromEntries(Object.entries(files).map(([name, { text, ...identity }]) => [name, identity])),
      instructions: "This loads the selected workflow through the WFI connector; it does not install a native skill. Read SKILL.md, PAPER_WORKFLOW.md, PROCEDURE.md and REFERENCE_ACCESS.md in full using read_wfi_workflow_file before proceeding beyond scope. Follow the selected package's own stages, contracts and supporting-file links, including knowledge/ paths; do not impose Module I's paper sequence on other tools. Read EXPORT.md before drafting and obtain the exact format, release manifest and Python helpers named there before executing package functions. Packaged relative links refer to the manifest keys here; obtain them through this connector, preserving relative paths in a local working directory instead of asking the user to upload or install anything. A reference to an installed package means this selected package: materialize the required unchanged files and verify their manifest digests before running its helpers. Retain complete stage files while drafting. Keep this workflow_digest and the original Canon selection for the assessment. The reference_selection returned by this start call already fulfils REFERENCE_ACCESS.md's instruction to start_canon_assessment once; do not start a second selection. Use its selection_id with read_canon_sections. If reference_selection is null, retain the explicit failure and stop source-grounded WFF work; the research assistants' declared non-WFF rule may permit ordinary work. Missing required references block scientific completion; offer only a clearly incomplete practice draft or neutral outline. Do not send paper data to this service. Do not claim scientific approval, native installation, complete reference access or verified saving from loading instructions alone.",
      first_read: { tool: "read_wfi_workflow_file", arguments: { workflow_id: id,
        workflow_digest: item.workflow_digest, file: "SKILL.md", first_section: 1 } },
    };
  }
  read(input: { workflow_id: string; workflow_digest: string; file: string; first_section: number }) {
    const item = this.items.get(input.workflow_id);
    if (!item || item.workflow_digest !== input.workflow_digest) throw new Error("Workflow changed or unavailable; no newer workflow substituted");
    if (!Object.hasOwn(item.files, input.file)) throw new Error("Workflow file unavailable; no path searched");
    const file = item.files[input.file];
    const parts: string[] = []; let part = "", size = 0;
    for (const c of file.text) {
      const n = Buffer.byteLength(c);
      if (size + n > 6000) { parts.push(part); part = ""; size = 0; }
      part += c; size += n;
    }
    if (part) parts.push(part);
    if (!Number.isInteger(input.first_section) || input.first_section < 1 || input.first_section > parts.length) throw new Error("Workflow section unavailable");
    const text = parts[input.first_section - 1];
    return { workflow_id: input.workflow_id, workflow_digest: item.workflow_digest, file: input.file,
      file_sha256: file.sha256, file_bytes: file.bytes, section: input.first_section, total_sections: parts.length,
      text, section_sha256: digest(text), section_bytes: Buffer.byteLength(text),
      next_read: input.first_section === parts.length ? null : { tool: "read_wfi_workflow_file",
        arguments: { ...input, first_section: input.first_section + 1 } },
      coverage_note: "UTF-8 byte-bounded text; boundaries can split words. Concatenate every section without adding separators to reconstruct this file. A final section ends only this file, not the workflow. Digests do not prove inspection or execution.", scientific_approval: false };
  }
}

export function registerWorkflowTools(server: McpServer, catalogue: WorkflowCatalogue, references: AssessmentReferenceSessions) {
  const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
  const wrap = async (run: () => unknown | Promise<unknown>) => {
    try { return { content: [{ type: "text" as const, text: JSON.stringify(await run()) }] }; }
    catch (error) { return { isError: true, content: [{ type: "text" as const,
      text: error instanceof Error ? error.message : "Workflow unavailable; no substitute selected" }] }; }
  };
  server.registerTool("list_wfi_workflows", { title: "Choose a WFI workflow",
    description: "Use FIRST when someone invokes WFI without choosing a specific workflow, including a bare WFI mention, greeting or request to get started. Show ALL available workflows immediately as a numbered menu with each name and short description, THEN ask them to choose by number or name. Do not ask them to name a workflow without showing the choices. Listing does not start an assessment or select Canon. Skip this menu if they already chose a specific workflow or explicitly ask to reopen a saved assessment. No module installation or paper upload.",
    inputSchema: z.object({}).strict(), annotations }, async () => wrap(() => catalogue.list()));
  server.registerTool("start_wfi_workflow", { title: "Start a WFI workflow",
    description: "Start the selected workflow for a NEW assessment. Returns its exact file manifest and selects the latest published Canon once. Then read required workflow files and Canon sections. No paper input or scientific approval.",
    inputSchema: z.object({ workflow_id: z.string().min(1).max(80) }).strict(), annotations }, async ({ workflow_id }) => wrap(async () => {
      const workflow = catalogue.start(workflow_id);
      try { return { ...workflow, reference_selection: await references.start() }; }
      catch (error) { return { ...workflow, reference_selection: null,
        reference_error: error instanceof Error ? error.message : "References unavailable; no substitution",
        reference_limit: "Reference selection failed. Do not claim a complete scientific assessment or silently use model memory." }; }
    }));
  server.registerTool("read_wfi_workflow_file", { title: "Read WFI workflow instructions or helper",
    description: "Read one bounded section of a selected workflow file. Use the exact workflow_digest, inspect every returned section and follow next_read until null. Files include workflow instructions and export helpers; never send paper text.",
    inputSchema: z.object({ workflow_id: z.string().min(1).max(80), workflow_digest: hash,
      file: fileName, first_section: z.number().int().positive() }).strict(), annotations }, async input => wrap(() => catalogue.read(input)));
}
