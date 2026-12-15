/** Optional workflow delivery from an explicitly staged catalogue.
 * No paper input/storage, source discovery, installation, or scientific approval.
 */
import type { WorkflowFileDelivery } from "./workflow-file-delivery.js";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AssessmentReferenceSessions } from "./assessment-mcp.js";
import { assertCatalogueMatchesPins, isExecutableFile, workflowFileName, type WorkflowPins, type WorkflowPin } from "./workflow-pins.js";

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hash = z.string().regex(/^[a-f0-9]{64}$/);
// Manifest keys only: relative package paths, never filesystem access.
const fileName = workflowFileName;
const fileSchema = z.object({ text: z.string().max(500000), bytes: z.number().int().positive().max(500000), sha256: hash }).strict();
const workflowSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,79}$/),
  name: z.string().min(1).max(150), description: z.string().min(1).max(1000),
  package_id: z.string().min(1).max(150), package_version: z.string().min(1).max(150),
  archive_sha256: hash,
  files: z.record(fileName, fileSchema),
}).strict();

/** Bounded chunks avoid the OS per-environment-variable limit for a portfolio. */
export function workflowCatalogueFromEnvironment(env: Record<string, string | undefined>,
  opts: { pins?: WorkflowPins } = {}): WorkflowCatalogue | undefined {
  const input = workflowCatalogueInputFromEnvironment(env);
  return input === undefined ? undefined : new WorkflowCatalogue(input, opts);
}

/** Decodes the staged catalogue JSON without validating it (validation happens in WorkflowCatalogue). */
export function workflowCatalogueInputFromEnvironment(env: Record<string, string | undefined>): unknown {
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
  return JSON.parse(gunzipSync(Buffer.from(data, "base64"), { maxOutputLength: 6 * 1024 * 1024 }).toString("utf8"));
}
const schema = z.object({ schema_version: z.literal("wfi.workflow-catalogue/0.1"),
  workflows: z.array(workflowSchema).min(1).max(32) }).strict();

/** Only construct download locations from reviewed WFI release pins, never variables or caller URLs. */
function packageDownload(pin: WorkflowPin) {
  const match = /^https:\/\/github\.com\/welfare-footprint-institute\/wfi-ai-connectors-public\/releases\/tag\/(workflow-pilot-(?:baseline-)?\d{4}-\d{2}-\d{2}\.\d+)$/.exec(pin.release);
  if (!match || !/^wfi-[a-z0-9-]+$/.test(pin.package_id)) return null;
  const tag = match[1];
  return { url: pin.release.replace('/tag/', '/download/') + '/' + pin.package_id + '.zip',
    sha256: pin.archive_sha256, package_id: pin.package_id, package_version: pin.package_version,
    release_url: pin.release,
    manifest_url: pin.release.replace('/tag/', '/download/') + '/workflow-release-manifest.json',
    verification_url: 'https://raw.githubusercontent.com/welfare-footprint-institute/wfi-ai-connectors-public/' + tag + '/releases/' + tag + '.json',
    root_directory: pin.package_id,
    publication_fields: { workflow_id: "workflows[].id", package_id: "workflows[].package_id", package_version: "workflows[].package_version" },
    before_execution: 'Follow verification_gate BEFORE ANY extraction, including a temporary unzip to read instructions. Download actual ZIP/publication bytes with the product file/code tool; do not transcribe helpers or run a supplied bootstrap. Use ordinary standard-library operations and fail-closed assertions. Never use main/latest or substitute a newer package.',
    verification_gate: {
      schema_version: 'wfi.client-loading-gate/0.1',
      enforcement: 'Agent instructions, not server enforcement of actions inside the AI product. Server-side committed workflow pins remain mandatory.',
      inspect_in_memory: 'Read ZIP members without extracting or writing them. Publication entries use workflows[].id, NOT workflow_id: match that id to the selected workflow/tool ID and match the exact package_id/package_version from the authenticated publication; reject missing or duplicate matches. Keep the complete downloaded publication on disk, but never print it or a prefix of it into context.',
      download_storage: 'The unopened ZIP and original publication may be saved outside the package directory. The checks below precede every write of an extracted package member.',
      checks_before_any_package_write: [
        'Assert publication schema, exact tag/repository URLs and package identity agree with this descriptor. Assert archive size against publication and SHA-256 against BOTH publication and this descriptor.',
        'Assert exact member names equal package_id/filename for every public files entry and every committed file_pin, with no extras, omissions or duplicates.',
        'Reject absolute/traversal paths, backslashes, links, directories, encrypted members and compression other than stored/deflated. Reject more than 32 files, more than 500000 bytes per file or more than 4194304 uncompressed bytes in total.',
        'Decode every member as complete UTF-8. Assert its byte count against the selected public files entry; assert SHA-256 against BOTH that public entry and the matching committed file_pin.pinned_sha256. Check instructions, release.json and workflow_runtime.py too. Recovery pins need not contain a separate byte count.',
      ],
      failure: 'Any missing fact, mismatch or failed check must raise/abort before any package file is written. Printing False or MISMATCH and continuing is not verification. Do not repair, substitute or run a package-provided verifier to bootstrap trust.',
      materialize: 'Only after ALL assertions pass, write the checked in-memory bytes to a fresh, empty, non-linked directory using exclusive file creation and refusing linked parents. Recheck every written size/hash before import. Never use unzip, tar, extract or extractall, even for preliminary instruction reading. Then call the verified runtime release check before its other helpers.',
      context_output: 'Output only this selected workflow identity, selected publication facts/file map as needed, and a concise successful check receipt. Never print another workflow, the full publication or a fixed-length prefix. Keep internal diagnostics out of the normal user flow.',
    } };
}

export class WorkflowCatalogue {
  private readonly items = new Map<string, z.infer<typeof workflowSchema> & { workflow_digest: string }>();
  private readonly releases = new Map<string, string>();
  private readonly acceptedPins?: WorkflowPins;
  /** With pins (required in production), every file must match a reviewed release pin. */
  constructor(input: unknown, opts: { pins?: WorkflowPins } = {}) {
    const catalogue = schema.parse(input);
    this.acceptedPins = opts.pins ? structuredClone(opts.pins) : undefined;
    if (opts.pins) {
      for (const [id, pin] of assertCatalogueMatchesPins(catalogue.workflows, opts.pins)) this.releases.set(id, pin.release);
    }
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
  /** Whether each file was checked against a committed release pin. */
  get pinned() { return this.releases.size === this.items.size; }

  private fileIdentity(id: string, name: string, file: { bytes: number; sha256: string }) {
    const release = this.releases.get(id);
    return { bytes: file.bytes, sha256: file.sha256, executable: isExecutableFile(name),
      pinned_sha256: release ? file.sha256 : null, release: release ?? null };
  }

  list() {
    const workflows = [...this.items.values()].map(({ files, ...item }) => ({ ...item, release: this.releases.get(item.id) ?? null }));
    return { workflows,
      menu: workflows.map((item, index) => `${index + 1}. ${item.name} — ${item.description}`).join("\n"),
      next_step: "Show the entire numbered menu with names and descriptions now, then ask which tool the person wants. They may reply with its number or name. Do not start a workflow or select Canon until they choose. Do not replace the menu with a question asking them to name a workflow.",
      status: "pilot", audience: "Pilot; fictional data only", scientific_approval: false,
      installation: "One WFI connection. Choose a workflow for each new assessment; no module ZIP or saved project instructions required for this route." };
  }
  /** Resolve an exact current or retained checker without starting an assessment or selecting Canon. */
  package(id: string, version: string) {
    const pins = this.acceptedPins?.workflows;
    if (!this.items.has(id) && !(pins && Object.hasOwn(pins, id))) {
      throw new Error('Unknown workflow_id. For a saved portfolio assessment use run.tool_id, not run.package_id or a package name/version prefix. For example, use neurophilosopher, not wfi-neurophilosopher. Module I compact records use module-i. Recheck the saved record and retry with its tool ID and unchanged package_version. This error does not establish that the saved package version is unavailable; no checker was substituted.');
    }
    const pin = pins && Object.hasOwn(pins, id) ? pins[id].find(p => p.package_version === version) : undefined;
    const download = pin && packageDownload(pin);
    if (!pin || !download) throw new Error('Exact reviewed package unavailable; no newer checker substituted');
    return { workflow_id: id, package_download: download, file_pins: Object.fromEntries(Object.entries(pin.files).map(([name, sha]) => [name, { executable: isExecutableFile(name), pinned_sha256: sha, release: pin.release }])), scientific_approval: false,
      instructions: 'Package lookup only: no workflow or Canon selection was started. Verify the exact published package before running its matching recovery helper. Preserve the saved assessment and reference identities.' };
  }
  start(id: string) {
    const item = this.items.get(id);
    if (!item) throw new Error("Workflow unavailable; no substitute selected");
    const { files, ...metadata } = item;
    const pin = this.acceptedPins?.workflows[id]?.find(p => p.package_version === item.package_version);
    return { ...metadata, scientific_approval: false, release: this.releases.get(id) ?? null,
      package_download: pin ? packageDownload(pin) : null,
      // Preserve the deployed bytes/sha256-only shape for existing loaders.
      files: Object.fromEntries(Object.entries(files).map(([name, { text, ...identity }]) => [name, identity])),
      file_pins: Object.fromEntries(Object.entries(files).map(([name, file]) => {
        const { bytes, sha256, ...pin } = this.fileIdentity(id, name, file);
        return [name, pin];
      })),
      instructions: "This loads the selected workflow through the WFI connector; it is not a natively installed skill. " +
        "PREFERRED LOADING: use package_download with ordinary HTTPS in the product code/file tool to download the actual reviewed ZIP and independent tagged manifest. Verify the archive hash/size, exact safe membership, every file hash/size and committed file_pins before extracting or running any supplied code. Do not copy helpers through model text when a download works. If network is blocked, stop and explain the limitation or offer the same verified ZIP upload; do not burn the allowance transcribing helpers. " +
        "Read SKILL.md, PAPER_WORKFLOW.md, PROCEDURE.md and REFERENCE_ACCESS.md from the verified local package before going beyond scope, " +
        "and follow the selected package's own stages, contracts and supporting-file links (including knowledge/ paths) rather than Module I's paper sequence. " +
        "Read EXPORT.md and RUNTIME.md before drafting. Keep the package relative paths in the local working directory. read_wfi_workflow_file remains available for bounded inspection or an explicitly requested fallback; do not automatically reconstruct every helper through it. " +
        "Files marked executable are code, and every file is pinned to a reviewed release (pinned_sha256 and release). " +
        "Before running any supplied code, check all actual package bytes against the independent publication and committed file_pins. Compute a code file's SHA-256 and run it only if that equals pinned_sha256; if it differs or pinned_sha256 is null, don't run it and tell the person. Do not reconstruct an already verified download through section calls. " +
        "Keep complete stage files while drafting, and keep this workflow_digest and the Canon selection for the assessment. " +
        "The reference_selection returned here already covers REFERENCE_ACCESS.md's single start_canon_assessment, so use its selection_id with read_canon_sections rather than starting another. " +
        "If reference_selection is null, report that references are unavailable and don't present source-grounded WFF work as complete; the workflow's own non-WFF rule says what ordinary help is still possible. " +
        "Missing required references block scientific completion; at most offer a clearly incomplete practice draft or neutral outline. " +
        "This pilot uses fictional data only: don't send paper text or personal data to this service. " +
        "Loading instructions alone doesn't establish scientific approval, native installation, complete reference access or verified saving.",
      first_read_note: "Legacy section fallback only; prefer package_download and read the verified local files.",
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
    const identity = this.fileIdentity(input.workflow_id, input.file, file);
    return { workflow_id: input.workflow_id, workflow_digest: item.workflow_digest, file: input.file,
      file_sha256: file.sha256, file_bytes: file.bytes, executable: identity.executable,
      pinned_sha256: identity.pinned_sha256, release: identity.release,
      section: input.first_section, total_sections: parts.length,
      text, section_sha256: digest(text), section_bytes: Buffer.byteLength(text),
      next_read: input.first_section === parts.length ? null : { tool: "read_wfi_workflow_file",
        arguments: { ...input, first_section: input.first_section + 1 } },
      coverage_note: "UTF-8 byte-bounded text; boundaries can split words. Concatenate every section without adding separators to reconstruct this file. A final section ends only this file, not the workflow. Digests do not prove inspection or execution.",
      ...(identity.executable ? { run_check: "Code file. Run it only if the SHA-256 of the complete reconstructed file equals pinned_sha256." } : {}),
      scientific_approval: false };
  }
}

export function registerWorkflowTools(server: McpServer, catalogue: WorkflowCatalogue, references: AssessmentReferenceSessions, delivery?: WorkflowFileDelivery, origin?: string) {
  const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
  const wrap = async (run: () => unknown | Promise<unknown>, mode: "attachments" | "https" = "https") => {
    try { const value = await run(); return delivery && mode === "attachments" ? delivery.attach(value, origin) : { content: [{ type: "text" as const, text: JSON.stringify(value) }] }; }
    catch (error) { return { isError: true, content: [{ type: "text" as const,
      text: error instanceof Error ? error.message : "Workflow unavailable; no substitute selected" }] }; }
  };
  server.registerTool("list_wfi_workflows", { title: "Choose a WFI workflow",
    description: "For REOPENING a saved assessment, read its run record first. Set workflow_id to run.tool_id, NOT run.package_id or a package name/version prefix: neurophilosopher, not wfi-neurophilosopher. Module I compact records use module-i. Supply that workflow_id and the exact saved run.package_version to resolve the reviewed public ZIP/checker; do not start a workflow, select Canon or substitute latest. On an unknown workflow_id, recheck the saved tool ID and retry without changing package_version. For NEW assessments: Use FIRST when someone invokes WFI without choosing a specific workflow, including a bare WFI mention, greeting or request to get started. Show ALL available workflows immediately as a numbered menu with each name and short description, THEN ask them to choose by number or name. Do not ask them to name a workflow without showing the choices. Listing does not start an assessment or select Canon. Skip this menu if they already chose a specific workflow. No module installation or paper upload.",
    inputSchema: z.object({ delivery_mode: z.enum(["attachments", "https"]).default("https").describe("Use attachments only for neurophilosopher, research-robustness or impact-assessment with the verified ChatGPT guide prompt; other tools and Claude retain https."), workflow_id: z.string().min(1).max(80).describe("Workflow/tool ID from saved run.tool_id (e.g. neurophilosopher), NOT run.package_id (e.g. wfi-neurophilosopher). Module I compact records use module-i. Omit for a new-assessment menu.").optional(), package_version: z.string().min(1).max(150).describe("Exact saved run.package_version; keep unchanged when correcting workflow_id. Supply both fields for recovery, neither for a new-assessment menu.").optional() }).strict(), annotations }, async input => wrap(() => {
      if (input.workflow_id === undefined && input.package_version === undefined) return {...catalogue.list(), ordinary_chat_file_delivery: {pilot_workflow_ids: delivery?.enabledWorkflowIds ?? [], other_workflows: 'Existing HTTPS routes remain available; ordinary Chat validation is pending.'}};
      if (input.workflow_id === undefined || input.package_version === undefined) throw new Error("Both workflow_id and package_version are required for an exact package lookup");
      const resolved=catalogue.package(input.workflow_id, input.package_version);
      if(input.delivery_mode==='attachments'){if(!delivery)throw new Error('File delivery unavailable; use the existing HTTPS route.');delivery.assertAllowed(input.workflow_id);}
      return resolved;
    }, input.delivery_mode));
  server.registerTool("start_wfi_workflow", { title: "Start a WFI workflow",
    description: "Start the selected workflow for a NEW assessment. Returns its exact file manifest and selects the latest published Canon once. Set delivery_mode=attachments ONLY for neurophilosopher, research-robustness or impact-assessment with the ChatGPT guide prompt. All other tools and Claude retain https; ordinary Chat attachment validation for other tools is pending. When connector attachments are supplied, use their actual local ZIP/publication bytes and the separately supplied WFI guide record (or independent tagged web retrieval). Otherwise download its reviewed ZIP through package_download. Verify the archive and all files against the independent publication and committed pins before code runs, then read the required local workflow files and Canon sections. No paper input or scientific approval.",
    inputSchema: z.object({ workflow_id: z.string().min(1).max(80), delivery_mode: z.enum(["attachments", "https"]).default("https").describe("attachments: host-materialized original files; https: original verified-download route for Claude/legacy clients") }).strict(), annotations }, async ({ workflow_id, delivery_mode }) => wrap(async () => {
      const workflow = catalogue.start(workflow_id);
      if(delivery_mode==='attachments'){if(!delivery)throw new Error('File delivery unavailable; use the existing HTTPS route.');delivery.assertAllowed(workflow_id);}
      try { return { ...workflow, reference_selection: await references.start() }; }
      catch (error) { return { ...workflow, reference_selection: null,
        reference_error: error instanceof Error ? error.message : "References unavailable; no substitution",
        reference_limit: "Reference selection failed. Do not claim a complete scientific assessment or silently use model memory." }; }
    }, delivery_mode));
  server.registerTool("read_wfi_workflow_file", { title: "Read WFI workflow instructions or helper",
    description: "Read one bounded section of a selected workflow file, using the workflow_digest from start_wfi_workflow; follow next_read until null to get the whole file. Files include workflow instructions and code helpers; code files carry a pinned SHA-256 to check before running. Don't send paper text.",
    inputSchema: z.object({ workflow_id: z.string().min(1).max(80), workflow_digest: hash,
      file: fileName, first_section: z.number().int().positive() }).strict(), annotations }, async input => wrap(() => catalogue.read(input)));
}
