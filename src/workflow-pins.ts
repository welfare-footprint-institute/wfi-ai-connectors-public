/** Release pins for workflow files.
 *
 * The workflow catalogue is supplied through Railway variables, which anyone
 * with Railway access can edit without review. Pins are committed to this
 * repository in src/workflow-pins.json (reviewed, protected main) and compiled
 * into the build, and the server refuses to start if any configured workflow
 * file differs from its pin. Variable-only changes cannot silently change accepted workflow files or
 * metadata. Administrators who can replace the server remain trusted; protected
 * reviews and deployment IAM must enforce the reviewed-source boundary. Each read response carries the pin so the workflow can
 * check a code file before running it.
 */
import { z } from "zod";
import committed from "./workflow-pins.json" with { type: "json" };

const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const workflowFileName = z.string().max(250).regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9][A-Za-z0-9_.-]*)*$/);
export const workflowId = z.string().regex(/^[a-z][a-z0-9-]{0,79}$/);

const pinSchema = z.object({
  name: z.string().min(1).max(150),
  description: z.string().min(1).max(1000),
  package_id: z.string().min(1).max(150),
  package_version: z.string().min(1).max(150),
  /** Tag or URL of the reviewed package release these hashes come from. */
  release: z.string().min(1).max(300).regex(/^\S+$/),
  archive_sha256: hash,
  files: z.record(workflowFileName, hash),
}).strict();

/** Each workflow may list up to sixteen accepted releases, so a new release can be
 * pinned (and deployed) before the Railway catalogue switches to it. */
// At most sixteen exact retained versions per tool; file delivery separately caps the complete inventory at160.
export const workflowPinsSchema = z.object({
  schema_version: z.literal("wfi.workflow-pins/0.1"),
  note: z.string().max(1000).optional(),
  workflows: z.record(workflowId, z.array(pinSchema).min(1).max(16)),
}).strict().superRefine((pins, ctx) => {
  for (const [id, releases] of Object.entries(pins.workflows)) {
    if (new Set(releases.map(r => r.package_version)).size !== releases.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${id}: duplicate package_version` });
    }
  }
});

export type WorkflowPins = z.infer<typeof workflowPinsSchema>;
export type WorkflowPin = z.infer<typeof pinSchema>;

/** Extensions treated as code a client might execute. */
const EXECUTABLE = /\.(py|pyw|ipynb|js|mjs|cjs|ts|tsx|sh|bash|zsh|ps1|bat|cmd|rb|pl|r|jl|sql|php|lua)$/i;
export const isExecutableFile = (name: string) => EXECUTABLE.test(name);

/** Pins compiled into the build from src/workflow-pins.json (no runtime file access). */
export function committedWorkflowPins(): WorkflowPins {
  return workflowPinsSchema.parse(committed);
}

type CatalogueWorkflow = { id: string; name: string; description: string; package_id: string; package_version: string; archive_sha256: string;
  files: Record<string, { sha256: string }> };

/** Returns the matching pin per workflow; throws, naming workflow IDs and file
 * paths only (never content), if any workflow differs from its pin. */
export function assertCatalogueMatchesPins(workflows: readonly CatalogueWorkflow[], pins: WorkflowPins): Map<string, WorkflowPin> {
  const problems: string[] = [];
  const matched = new Map<string, WorkflowPin>();
  for (const id of Object.keys(pins.workflows)) {
    if (!workflows.some(w => w.id === id)) problems.push(`${id}: pinned workflow missing from catalogue`);
  }
  for (const workflow of workflows) {
    const releases = Object.hasOwn(pins.workflows, workflow.id) ? pins.workflows[workflow.id] : [];
    const pin = releases.find(r => r.package_version === workflow.package_version);
    if (!pin) { problems.push(`${workflow.id}: not pinned`); continue; }
    matched.set(workflow.id, pin);
    if (pin.name !== workflow.name || pin.description !== workflow.description) {
      problems.push(`${workflow.id}: model-facing metadata differs from pin`);
    }
    if (pin.package_id !== workflow.package_id || pin.archive_sha256 !== workflow.archive_sha256) {
      problems.push(`${workflow.id}: package identity differs from pin`);
    }
    for (const name of Object.keys(workflow.files)) {
      if (!Object.hasOwn(pin.files, name)) problems.push(`${workflow.id}/${name}: not pinned`);
      else if (pin.files[name] !== workflow.files[name].sha256) problems.push(`${workflow.id}/${name}: hash differs from pin`);
    }
    for (const name of Object.keys(pin.files)) {
      if (!Object.hasOwn(workflow.files, name)) problems.push(`${workflow.id}/${name}: pinned but missing`);
    }
  }
  if (problems.length) {
    throw new Error(`Workflow catalogue does not match workflow-pins.json (${problems.length}): ${problems.slice(0, 20).join("; ")}`);
  }
  return matched;
}

/** Builds pins from a staged catalogue (used by scripts/workflow-pins.ts). With
 * `keep`, releases already pinned for other versions stay accepted (newest first, max 16; overflow fails without dropping history). */
export function pinsFromCatalogue(workflows: readonly CatalogueWorkflow[], releases: Record<string, string>, keep?: WorkflowPins): WorkflowPins {
  const missing = workflows.filter(w => !releases[w.id]).map(w => w.id);
  if (missing.length) throw new Error(`Missing --release for: ${missing.join(", ")}`);
  const result: Record<string, WorkflowPin[]> = keep ? structuredClone(keep.workflows) : {};
  for (const w of workflows) {
    const pin: WorkflowPin = { name: w.name, description: w.description,
      package_id: w.package_id, package_version: w.package_version, release: releases[w.id],
      archive_sha256: w.archive_sha256,
      files: Object.fromEntries(Object.entries(w.files).sort(([a], [b]) => a.localeCompare(b)).map(([name, f]) => [name, f.sha256])) };
    result[w.id] = [pin, ...(result[w.id] ?? []).filter(r => r.package_version !== w.package_version)];
  }
  return workflowPinsSchema.parse({ schema_version: "wfi.workflow-pins/0.1",
    note: keep?.note ?? "Release pins for every workflow file the connector may serve. Merge only through a reviewed PR.",
    workflows: Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b))) });
}
