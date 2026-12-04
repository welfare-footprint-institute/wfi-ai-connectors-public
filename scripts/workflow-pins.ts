/** Generate src/workflow-pins.json from a staged workflow catalogue.
 *
 *   npx tsx scripts/workflow-pins.ts --catalogue staged-catalogue.json \
 *     --release module-i=https://github.com/<org>/<package-repo>/releases/tag/<tag> [--release <id>=<tag-or-url> ...] \
 *     > src/workflow-pins.json
 *
 * Or, with the Railway variables exported in the current shell
 * (WFI_WORKFLOW_CATALOGUE_GZIP_BASE64 and its _2 ... _8 chunks), omit --catalogue.
 * Add --keep src/workflow-pins.json to keep already-pinned releases accepted, so the
 * new pins can be deployed before the Railway catalogue switches over.
 * Prints only hashes and identifiers, never file text. Review the output against
 * each package's tagged release before opening the PR.
 */
import { readFileSync } from "node:fs";
import { WorkflowCatalogue, workflowCatalogueInputFromEnvironment } from "../src/workflow-mcp.js";
import { pinsFromCatalogue, workflowPinsSchema, type WorkflowPins } from "../src/workflow-pins.js";

const args = process.argv.slice(2);
let cataloguePath: string | undefined;
let keep: WorkflowPins | undefined;
const releases: Record<string, string> = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--catalogue") cataloguePath = args[++i];
  else if (args[i] === "--keep") keep = workflowPinsSchema.parse(JSON.parse(readFileSync(args[++i], "utf8")));
  else if (args[i] === "--release") {
    const [id, ...rest] = (args[++i] ?? "").split("=");
    if (!id || !rest.length) throw new Error("--release needs <workflow-id>=<tag-or-url>");
    releases[id] = rest.join("=");
  } else throw new Error(`Unknown argument: ${args[i]}`);
}

const input = cataloguePath ? JSON.parse(readFileSync(cataloguePath, "utf8")) : workflowCatalogueInputFromEnvironment(process.env);
if (input === undefined) throw new Error("No catalogue: pass --catalogue or export WFI_WORKFLOW_CATALOGUE_GZIP_BASE64");
new WorkflowCatalogue(input); // validates sizes and content hashes before pinning
const workflows = (input as { workflows: Parameters<typeof pinsFromCatalogue>[0] }).workflows;
process.stdout.write(JSON.stringify(pinsFromCatalogue(workflows, releases, keep), null, 2) + "\n");
