import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { pinsFromCatalogue } from "../src/workflow-pins.js";
import { WorkflowCatalogue, workflowCatalogueFromEnvironment } from "../src/workflow-mcp.js";
import { startAssessmentHttp } from "../src/assessment-http.js";
import { baseIndexObject } from "./fixtures.js";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function fixture(text = "Invented workflow 🌳\r\n".repeat(800)) {
  return { schema_version: "wfi.workflow-catalogue/0.1", workflows: [{
    id: "module-i", name: "Invented Module I fixture", description: "Synthetic transport test only",
    package_id: "invented", package_version: "0.1", archive_sha256: "1".repeat(64),
    files: { "SKILL.md": { text, bytes: Buffer.byteLength(text), sha256: sha(text) } },
  }] };
}
const decode = (r: any) => { if (r.isError) throw new Error(r.content[0].text); return JSON.parse(r.content[0].text); };

it("reconstructs exact workflow bytes and refuses changed workflow identities and unknown files", () => {
  const f = fixture(), catalogue = new WorkflowCatalogue(f);
  const start = catalogue.start("module-i");
  expect(catalogue.list().scientific_approval).toBe(false);
  expect(JSON.stringify(catalogue.list())).not.toContain(f.workflows[0].files["SKILL.md"].text);
  let request: any = start.first_read, text = "", sections = 0;
  while (request) {
    const r = catalogue.read(request.arguments); sections++;
    expect(r.section_bytes).toBeLessThanOrEqual(6000);
    expect(r.text).not.toContain("\ufffd");
    expect(sha(r.text)).toBe(r.section_sha256);
    text += r.text; request = r.next_read;
  }
  expect(sections).toBeGreaterThan(1); expect(text).toBe(f.workflows[0].files["SKILL.md"].text);
  expect(sha(text)).toBe(start.files["SKILL.md"].sha256);
  for (const file of ["../private.txt", "constructor", "absent.py"]) {
    expect(() => catalogue.read({ ...start.first_read.arguments, file })).toThrow("unavailable");
  }
  expect(() => catalogue.read({ ...start.first_read.arguments, first_section: 9999 })).toThrow("unavailable");
  expect(() => new WorkflowCatalogue(fixture("Changed instructions")).read(start.first_read.arguments)).toThrow("changed");
  // Caller mutation cannot rewrite the already loaded catalogue.
  f.workflows[0].files["SKILL.md"].text = "Tampered";
  expect(catalogue.read(start.first_read.arguments).text).not.toBe("Tampered");
});

it("rejects malformed, oversized, duplicate and mismatched catalogues", () => {
  const badHash = fixture(); badHash.workflows[0].files["SKILL.md"].sha256 = "2".repeat(64);
  expect(() => new WorkflowCatalogue(badHash)).toThrow("identity");
  const badSize = fixture(); badSize.workflows[0].files["SKILL.md"].bytes++;
  expect(() => new WorkflowCatalogue(badSize)).toThrow("identity");
  const duplicate = fixture(); duplicate.workflows.push(duplicate.workflows[0]);
  expect(() => new WorkflowCatalogue(duplicate)).toThrow("membership");
  expect(() => new WorkflowCatalogue(fixture("x".repeat(500001)))).toThrow();
  expect(() => new WorkflowCatalogue({ ...fixture(), private_path: "/secret" })).toThrow();
});

it("keeps independently selected workflows and their file identities separate", () => {
  const a = fixture("Invented first workflow"), b = fixture("Invented second workflow");
  b.workflows[0].id = "second-workflow";
  const catalogue = new WorkflowCatalogue({ ...a, workflows: [...a.workflows, ...b.workflows] });
  expect(catalogue.list().workflows.map(x => x.id)).toEqual(["module-i", "second-workflow"]);
  const first = catalogue.start("module-i"), second = catalogue.start("second-workflow");
  expect(catalogue.read(first.first_read.arguments).text).toBe("Invented first workflow");
  expect(catalogue.read(second.first_read.arguments).text).toBe("Invented second workflow");
  expect(() => catalogue.read({ ...first.first_read.arguments, workflow_id: "second-workflow" })).toThrow("changed");
});

it("serves exact declared nested knowledge without interpreting paths", () => {
  const f = fixture("Invented procedure"), nested = "Invented nested knowledge 🌳\r\n";
  const files = f.workflows[0].files as Record<string, {text: string; bytes: number; sha256: string}>;
  files["knowledge/step_01.md"] = { text: nested, bytes: Buffer.byteLength(nested), sha256: sha(nested) };
  const catalogue = new WorkflowCatalogue(f), start = catalogue.start("module-i");
  expect(catalogue.read({ ...start.first_read.arguments, file: "knowledge/step_01.md" }).text).toBe(nested);
  for (const name of ["../private.md", "knowledge/../private.md", "/absolute.md", "knowledge//bad.md", "knowledge\\bad.md"]) {
    const invalid = fixture("Invented text");
    (invalid.workflows[0].files as typeof files)[name] = files["knowledge/step_01.md"];
    expect(() => new WorkflowCatalogue(invalid)).toThrow();
  }
});

it("loads the original single configuration or bounded contiguous portfolio chunks", () => {
  const key = "WFI_WORKFLOW_CATALOGUE_GZIP_BASE64";
  const encoded = gzipSync(JSON.stringify(fixture())).toString("base64");
  const single = workflowCatalogueFromEnvironment({ [key]: encoded })!;
  const chunked = workflowCatalogueFromEnvironment({ [key]: encoded.slice(0, 64), [`${key}_2`]: encoded.slice(64) })!;
  expect(chunked.list()).toEqual(single.list());
  expect(workflowCatalogueFromEnvironment({})).toBeUndefined();
  for (const env of [{ [`${key}_2`]: encoded }, { [key]: encoded.slice(0, 64), [`${key}_3`]: encoded.slice(64) },
    { [key]: "x".repeat(100001) }, { [key]: "invalid_" }]) {
    expect(() => workflowCatalogueFromEnvironment(env)).toThrow();
  }
});

it("offers workflow selection and one coherent reference selection through the same HTTP MCP connection", async () => {
  let current = "1".repeat(40), resolutions = 0;
  const server = await startAssessmentHttp({ workflows: new WorkflowCatalogue(fixture()), fetcher: async url => {
    if (url.startsWith("https://api.github.com/")) { resolutions++; return JSON.stringify({ sha: current }); }
    if (url.endsWith("/canon_index.yaml")) return JSON.stringify(baseIndexObject());
    return "Invented source from the requested revision";
  } });
  const client = new Client({ name: "single-connection-check", version: "0.1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.origin + "/mcp")));
  try {
    const names = (await client.listTools()).tools.map(t => t.name);
    expect(names).toEqual(expect.arrayContaining(["list_wfi_workflows", "start_wfi_workflow", "read_wfi_workflow_file", "read_canon_sections"]));
    const call = async (name: string, args = {}) => decode(await client.callTool({ name, arguments: args }));
    expect((await call("list_wfi_workflows")).workflows).toHaveLength(1);
    const a = await call("start_wfi_workflow", { workflow_id: "module-i" });
    expect(a.reference_selection.revision).toBe(current); expect(resolutions).toBe(1);
    current = "2".repeat(40);
    const r = await call("read_canon_sections", { selection_id: a.reference_selection.selection_id, entry_id: "terminology", first_section: 1 });
    expect(r.revision).toBe("1".repeat(40)); expect(resolutions).toBe(1);
    expect((await call("read_wfi_workflow_file", a.first_read.arguments)).workflow_digest).toBe(a.workflow_digest);
    const b = await call("start_wfi_workflow", { workflow_id: "module-i" });
    expect(b.reference_selection.revision).toBe(current); expect(resolutions).toBe(2);
    for (const [name, args] of [["list_wfi_workflows", { paper: "private paper" }],
      ["start_wfi_workflow", { workflow_id: "module-i", paper: "private paper" }],
      ["read_wfi_workflow_file", { ...a.first_read.arguments, paper: "private paper" }]]) {
      const bad = await client.callTool({ name: name as string, arguments: args as any });
      expect(bad.isError).toBe(true);
    }
    await expect(call("start_wfi_workflow", { workflow_id: "not-installed" })).rejects.toThrow("unavailable");
    expect(resolutions).toBe(2);
  } finally { await client.close(); await server.close(); }
});

it("advertises a complete startup menu without selecting references or a workflow", async () => {
  const first = fixture("Invented procedure"), second = fixture("Different invented procedure");
  second.workflows[0] = { ...second.workflows[0], id: "second-workflow", name: "Invented second tool", description: "Different synthetic purpose" };
  let fetches = 0;
  const server = await startAssessmentHttp({ workflows: new WorkflowCatalogue({ ...first,
    workflows: [...first.workflows, ...second.workflows] }), fetcher: async () => { fetches++; throw new Error("No retrieval during discovery"); } });
  const client = new Client({ name: "startup-menu-check", version: "0.1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.origin + "/mcp")));
  try {
    const instructions = client.getInstructions()!;
    expect(instructions).toContain("call list_wfi_workflows FIRST");
    expect(instructions).toContain("If they name a workflow, start that one");
    expect(instructions).toContain("reopen a saved assessment");
    expect(instructions).toContain("own instructions take precedence");
    expect(instructions).toContain("fictional data only");
    const tools = await client.listTools();
    const listDescription = tools.tools.find(t => t.name === "list_wfi_workflows")?.description ?? "";
    expect(listDescription).toContain("numbered menu");
    expect(instructions).toContain("bare WFI mention");
    expect(instructions).toContain("Show ALL returned workflows");
    expect(instructions).toContain("Wait for their choice");
    expect(listDescription).toContain("Use FIRST");
    const result = decode(await client.callTool({ name: "list_wfi_workflows", arguments: {} }));
    expect(result.menu.split("\n")).toEqual([
      "1. Invented Module I fixture — Synthetic transport test only",
      "2. Invented second tool — Different synthetic purpose",
    ]);
    expect(result.workflows.map((item: any) => item.id)).toEqual(["module-i", "second-workflow"]);
    expect(result.next_step).toContain("number or name");
    expect(result.reference_selection).toBeUndefined();
    expect(result.files).toBeUndefined();
    expect(fetches).toBe(0);
  } finally { await client.close(); await server.close(); }
});

it("exposes reference failure without inventing a revision or hiding the workflow", async () => {
  const server = await startAssessmentHttp({ workflows: new WorkflowCatalogue(fixture()), fetcher: async () => { throw new Error("Synthetic unavailable"); } });
  const client = new Client({ name: "failure-check", version: "0.1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.origin + "/mcp")));
  try {
    const r = decode(await client.callTool({ name: "start_wfi_workflow", arguments: { workflow_id: "module-i" } }));
    expect(r.reference_selection).toBeNull(); expect(r.reference_error).toContain("Synthetic unavailable");
    expect(r.scientific_approval).toBe(false); expect(r.first_read.arguments.file).toBe("SKILL.md");
  } finally { await client.close(); await server.close(); }
});

it("keeps workflow tools disabled when no catalogue was explicitly configured", async () => {
  const server = await startAssessmentHttp();
  const client = new Client({ name: "disabled-check", version: "0.1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.origin + "/mcp")));
  try {
    expect((await client.listTools()).tools.map(t => t.name)).not.toContain("start_wfi_workflow");
  } finally { await client.close(); await server.close(); }
});


it("resolves a reviewed recovery ZIP through the existing HTTP tool without fetching Canon", async () => {
  const f = fixture("Invented procedure"), old = structuredClone(f.workflows[0]);
  f.workflows[0].package_id = old.package_id = "wfi-module-i";
  f.workflows[0].package_version = "new"; old.package_version = "old";
  const release = "https://github.com/welfare-footprint-institute/wfi-ai-connectors-public/releases/tag/";
  const pins = pinsFromCatalogue(f.workflows, {"module-i":release+"workflow-pilot-2026-12-07.3"},
    pinsFromCatalogue([old], {"module-i":release+"workflow-pilot-2026-12-07.2"}));
  let fetches = 0;
  const server = await startAssessmentHttp({workflows:new WorkflowCatalogue(f,{pins}),
    fetcher:async()=>{fetches++;throw new Error("No Canon retrieval during recovery lookup");}});
  const client = new Client({name:"exact-package-lookup",version:"0.1"});
  await client.connect(new StreamableHTTPClientTransport(new URL(server.origin+"/mcp")));
  try {
    const tools = (await client.listTools()).tools;
    expect(tools).toHaveLength(5);
    const lookup = tools.find(t => t.name === 'list_wfi_workflows')!;
    expect(lookup.description).toContain('run.tool_id, NOT run.package_id');
    expect(JSON.stringify(lookup.inputSchema)).toContain('saved run.tool_id');
    expect(client.getInstructions()).toContain('workflow_id must be run.tool_id');
    // The native Claude failure used the package ID as workflow_id. Explain
    // that error before testing the same exact version with the saved tool ID.
    const wrongId = await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'wfi-module-i',package_version:'old'}});
    expect(wrongId.isError).toBe(true);
    expect(wrongId.content).toEqual([{type:'text',text:expect.stringContaining('Unknown workflow_id')}]);
    expect(JSON.stringify(wrongId.content)).toContain('run.tool_id, not run.package_id');
    expect(JSON.stringify(wrongId.content)).toContain('unchanged package_version');
    expect(JSON.stringify(wrongId.content)).not.toContain('Exact reviewed package unavailable;');
    const result = decode(await client.callTool({name:"list_wfi_workflows",arguments:{workflow_id:"module-i",package_version:"old"}}));
    expect(result.package_download.package_version).toBe("old");
    const gate = result.package_download.verification_gate;
    expect(gate.schema_version).toBe('wfi.client-loading-gate/0.1');
    expect(gate.inspect_in_memory).toContain('never print it or a prefix');
    expect(gate.failure).toContain('raise/abort before any package file is written');
    expect(gate.materialize).toContain('Never use unzip, tar, extract or extractall');
    expect(gate.enforcement).toContain('not server enforcement');
    expect(gate.checks_before_any_package_write.join(' ')).toContain('4194304');
    expect(gate.checks_before_any_package_write.join(' ')).toContain('committed file_pin');
    expect(catalogueGate(f, pins)).toEqual(gate);
    expect(result.package_download.url).toContain("workflow-pilot-2026-12-07.2/wfi-module-i.zip");
    expect(result.file_pins['SKILL.md'].pinned_sha256).toBe(pins.workflows['module-i'][1].files['SKILL.md']);
    expect(result).not.toHaveProperty('reference_selection');
    const missingVersion = await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'module-i',package_version:'absent'}});
    expect(missingVersion.isError).toBe(true);
    expect(missingVersion.content).toEqual([{type:'text',text:'Exact reviewed package unavailable; no newer checker substituted'}]);
    for (const arguments_ of [{workflow_id:'module-i'},{package_version:'old'},{workflow_id:'module-i',package_version:'absent'},{workflow_id:'module-i',package_version:'old',paper:'private'}]) {
      expect((await client.callTool({name:'list_wfi_workflows',arguments:arguments_})).isError).toBe(true);
    }
    expect(fetches).toBe(0);
  } finally {await client.close();await server.close();}
});

// New assessments receive the same complete gate before any local instruction read;
// retained-version recovery must not depend on a newer RUNTIME.md being installed.
function catalogueGate(f: ReturnType<typeof fixture>, pins: ReturnType<typeof pinsFromCatalogue>) {
  return new WorkflowCatalogue(f, {pins}).start('module-i').package_download!.verification_gate;
}
