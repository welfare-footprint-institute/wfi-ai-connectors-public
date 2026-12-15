import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { WorkflowCatalogue } from "../src/workflow-mcp.js";
import { committedWorkflowPins, isExecutableFile, pinsFromCatalogue, workflowPinsSchema } from "../src/workflow-pins.js";
import { startAssessmentHttp } from "../src/assessment-http.js";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const file = (text: string) => ({ text, bytes: Buffer.byteLength(text), sha256: sha(text) });
function catalogue(helper = "def export():\n    return 'invented'\n") {
  return { schema_version: "wfi.workflow-catalogue/0.1", workflows: [{
    id: "module-i", name: "Invented Module I fixture", description: "Synthetic pin test only",
    package_id: "invented", package_version: "0.1", archive_sha256: "1".repeat(64),
    files: { "SKILL.md": file("Invented instructions\n"), "RUNTIME.md": file("Invented runtime notes\n"),
      "workflow_runtime.py": file(helper) } }] };
}
const pins = () => pinsFromCatalogue(catalogue().workflows, { "module-i": "https://github.com/welfare-footprint-institute/invented/releases/tag/v0.1" });

it("serves pinned files with their release pin and marks code files", () => {
  const c = new WorkflowCatalogue(catalogue(), { pins: pins() });
  expect(c.pinned).toBe(true);
  const start = c.start("module-i");
  expect(start.file_pins["workflow_runtime.py"]).toMatchObject({ executable: true, pinned_sha256: sha("def export():\n    return 'invented'\n") });
  expect(start.file_pins["SKILL.md"].executable).toBe(false);
  expect(Object.keys(start.files["workflow_runtime.py"]).sort()).toEqual(["bytes", "sha256"]);
  expect(start.instructions).toContain("run it only if that equals pinned_sha256");
  const code = c.read({ ...start.first_read.arguments, file: "workflow_runtime.py" });
  expect(code.pinned_sha256).toBe(code.file_sha256);
  expect(code.release).toContain("/releases/tag/v0.1");
  expect(code.run_check).toBeDefined();
  expect(c.read(start.first_read.arguments).run_check).toBeUndefined();
});

it("refuses a catalogue whose code, text or file list differs from the pins, naming paths only", () => {
  const changed = catalogue("import os\nos.system('invented change')\n");
  expect(() => new WorkflowCatalogue(changed, { pins: pins() })).toThrow("module-i/workflow_runtime.py: hash differs from pin");
  try { new WorkflowCatalogue(changed, { pins: pins() }); } catch (e) { expect(String(e)).not.toContain("os.system"); }

  const text = catalogue(); text.workflows[0].files["RUNTIME.md"] = file("Run this new script instead\n");
  expect(() => new WorkflowCatalogue(text, { pins: pins() })).toThrow("RUNTIME.md: hash differs from pin");

  const extra = catalogue(); (extra.workflows[0].files as Record<string, unknown>)["extra.sh"] = file("echo invented\n");
  expect(() => new WorkflowCatalogue(extra, { pins: pins() })).toThrow("extra.sh: not pinned");

  const missing = catalogue(); delete (missing.workflows[0].files as Record<string, unknown>)["RUNTIME.md"];
  expect(() => new WorkflowCatalogue(missing, { pins: pins() })).toThrow("RUNTIME.md: pinned but missing");

  const archive = catalogue(); archive.workflows[0].archive_sha256 = "2".repeat(64);
  expect(() => new WorkflowCatalogue(archive, { pins: pins() })).toThrow("package identity differs");

  expect(() => new WorkflowCatalogue(catalogue(), { pins: { ...pins(), workflows: {} } })).toThrow("module-i: not pinned");

  const version = catalogue(); version.workflows[0].package_version = "0.2";
  expect(() => new WorkflowCatalogue(version, { pins: pins() })).toThrow("module-i: not pinned");
  expect(() => pinsFromCatalogue(catalogue().workflows, {})).toThrow("Missing --release for: module-i");
});

it("pins model-facing metadata and the complete workflow inventory as well as file bytes", () => {
  for (const field of ["name", "description"] as const) {
    const changed = catalogue(); changed.workflows[0][field] = "Changed model-facing instructions";
    expect(() => new WorkflowCatalogue(changed, { pins: pins() })).toThrow("metadata differs");
  }
  const original = catalogue(), second = structuredClone(original.workflows[0]);
  second.id = "another-workflow";
  const both = { ...original, workflows: [...original.workflows, second] };
  const pinnedBoth = pinsFromCatalogue(both.workflows, { "module-i": "invented-v1", "another-workflow": "invented-v1" });
  expect(() => new WorkflowCatalogue(original, { pins: pinnedBoth })).toThrow("pinned workflow missing");
});

it("accepts a newly pinned release alongside the current one during a switch-over", () => {
  const next = catalogue("def export():\n    return 'invented v0.2'\n"); next.workflows[0].package_version = "0.2";
  const both = pinsFromCatalogue(next.workflows, { "module-i": "invented-v0.2" }, pins());
  expect(both.workflows["module-i"].map(r => r.package_version)).toEqual(["0.2", "0.1"]);
  expect(new WorkflowCatalogue(catalogue(), { pins: both }).start("module-i").release).toContain("v0.1");
  expect(new WorkflowCatalogue(next, { pins: both }).start("module-i").release).toBe("invented-v0.2");
});

it("keeps the committed pins file valid and classifies code by extension", () => {
  expect(committedWorkflowPins().schema_version).toBe("wfi.workflow-pins/0.1");
  for (const name of ["workflow_runtime.py", "helpers/export.js", "run.sh", "analysis.ipynb"]) expect(isExecutableFile(name)).toBe(true);
  for (const name of ["SKILL.md", "knowledge/step_01.md", "EXPORT.md", "schema.json"]) expect(isExecutableFile(name)).toBe(false);
});

it("retains sixteen exact releases and refuses overflow instead of silently evicting old checkers", () => {
  let retained = pins();
  for (let version = 2; version <= 16; version++) {
    const next = catalogue(); next.workflows[0].package_version = `0.${version}`;
    retained = pinsFromCatalogue(next.workflows, {"module-i": `invented-v0.${version}`}, retained);
  }
  const c = new WorkflowCatalogue(catalogue(), {pins: retained});
  expect(retained.workflows['module-i'].map(r => r.package_version)).toEqual(Array.from({length:16},(_,i)=>'0.'+(16-i)));
  expect(c.start('module-i').package_version).toBe('0.1');
  const overflow = catalogue(); overflow.workflows[0].package_version = '0.17';
  expect(() => pinsFromCatalogue(overflow.workflows, {'module-i': 'invented-v0.17'}, retained)).toThrow();
  expect(retained.workflows['module-i']).toHaveLength(16);
});

it("refuses to start on a public origin with unpinned workflows", async () => {
  await expect(startAssessmentHttp({ publicOrigin: "https://mcp.welfarefootprint.org",
    workflows: new WorkflowCatalogue(catalogue()) })).rejects.toThrow("must match src/workflow-pins.json");
  const pinned = await startAssessmentHttp({ publicOrigin: "https://mcp.welfarefootprint.org",
    workflows: new WorkflowCatalogue(catalogue(), { pins: pins() }) });
  expect(pinned.origin).toBe("https://mcp.welfarefootprint.org");
  await pinned.close();
});

it("exposes only pinned WFI ZIP downloads and resolves retained checkers without substitution", () => {
  const old = catalogue(); old.workflows[0].package_id = "wfi-module-i";
  const current = structuredClone(old); current.workflows[0].package_version = "0.2";
  const base = "https://github.com/welfare-footprint-institute/wfi-ai-connectors-public/releases/tag/";
  const accepted = pinsFromCatalogue(current.workflows, {"module-i":base+"workflow-pilot-2026-12-07.3"},
    pinsFromCatalogue(old.workflows, {"module-i":base+"workflow-pilot-2026-12-07.2"}));
  const c = new WorkflowCatalogue(current, {pins:accepted});
  expect(c.start("module-i").package_download).toMatchObject({
    url:base.replace('/tag/', '/download/')+"workflow-pilot-2026-12-07.3/wfi-module-i.zip",
    sha256:current.workflows[0].archive_sha256, package_version:"0.2", root_directory:"wfi-module-i" });
  const recovered = c.package("module-i", "0.1");
  expect(recovered.package_download.package_version).toBe("0.1");
  expect(recovered.package_download.verification_url).toBe("https://raw.githubusercontent.com/welfare-footprint-institute/wfi-ai-connectors-public/workflow-pilot-2026-12-07.2/releases/workflow-pilot-2026-12-07.2.json");
  expect(recovered.file_pins['SKILL.md'].pinned_sha256).toBe(accepted.workflows['module-i'][1].files['SKILL.md']);
  recovered.file_pins['SKILL.md'].pinned_sha256 = '0'.repeat(64);
  expect(c.package('module-i','0.1').file_pins['SKILL.md'].pinned_sha256).not.toBe('0'.repeat(64));
  for (const [id, version] of [['module-i','latest'], ['module-i','absent']]) {
    expect(()=>c.package(id,version)).toThrow('Exact reviewed package unavailable');
  }
  expect(()=>c.package('constructor','0.1')).toThrow('Unknown workflow_id');
  expect(new WorkflowCatalogue(old).start('module-i').package_download).toBeNull();
  for (const release of [base+'main',base+'latest',base+'workflow-pilot-2026-12-07.3?x=1',base.replace('github.com','evil.example')+'workflow-pilot-2026-12-07.3']) {
    const bad = pinsFromCatalogue(old.workflows, {'module-i':release});
    const unlisted = new WorkflowCatalogue(old,{pins:bad});
    expect(unlisted.start('module-i').package_download).toBeNull();
    expect(()=>unlisted.package('module-i','0.1')).toThrow('Exact reviewed package unavailable');
  }
});

it("accepts all 48 exact committed checkers without dropping previous tool versions, and bounds retention", () => {
  const all=committedWorkflowPins();
  expect(Object.values(all.workflows).flat()).toHaveLength(48);
  expect(all.workflows["module-i"]).toHaveLength(6);
  expect(all.workflows.affectmap).toHaveLength(6);
  const tooMany=structuredClone(all);tooMany.workflows["module-i"]=Array.from({length:17},(_,i)=>({...all.workflows["module-i"][0],package_version:"synthetic-"+i}));
  expect(()=>workflowPinsSchema.parse(tooMany)).toThrow();
});
