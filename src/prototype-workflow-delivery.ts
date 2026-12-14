/** Experimental transport adapter; original public package bytes stay unchanged. */
import { createHash } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { WorkflowCatalogue } from './workflow-mcp.js';
import { committedWorkflowPins } from './workflow-pins.js';
import type { AssessmentReferenceSessions } from './assessment-mcp.js';
import staged from './file-delivery-workflow-assets.json' with {type:'json'};

const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
export function preparePrototypeDelivery(input=staged) {
  const pins=committedWorkflowPins();
  const pin=pins.workflows.neurophilosopher.find(p=>p.package_version===input.workflow.package_version);
  if(!pin || input.workflow.id!=='neurophilosopher') throw Error('Prototype exact package unavailable');
  const archive=Buffer.from(input.archive_base64,'base64');
  const publication=Buffer.from(input.publication_text);
  const m=JSON.parse(input.publication_text);
  const releaseTag=pin.release.split('/').at(-1);
  const expectedVerification='https://raw.githubusercontent.com/welfare-footprint-institute/wfi-ai-connectors-public/'+releaseTag+'/releases/'+releaseTag+'.json';
  if(archive.toString('base64')!==input.archive_base64 || sha(archive)!==pin.archive_sha256 ||
    sha(publication)!==input.publication_sha256 || sha(publication)!=='6b184b172f3ab99cbd7dd4228fabae2680e360bb48e2e864078914749721bcd5' || m.release_url!==pin.release || m.verification_url!==expectedVerification ||
    m.release_tag!==releaseTag || m.schema_version!=='wfi.workflow-release/0.1' || m.workflows.length!==1) throw Error('Prototype publication mismatch');
  const w=m.workflows[0];
  if(w.package_id!==pin.package_id || w.package_version!==pin.package_version || w.archive_sha256!==pin.archive_sha256 ||
    w.archive_bytes!==archive.length || JSON.stringify(Object.keys(w.files).sort())!==JSON.stringify(Object.keys(pin.files).sort())) throw Error('Prototype package mismatch');
  for(const [name,hash] of Object.entries(pin.files)) {
    const f=input.workflow.files[name as keyof typeof input.workflow.files];
    if(!f || sha(Buffer.from(f.text))!==hash || f.bytes!==Buffer.byteLength(f.text) || w.files[name].sha256!==hash || w.files[name].bytes!==f.bytes) throw Error('Prototype file pin mismatch');
  }
  const catalogue=new WorkflowCatalogue({schema_version:'wfi.workflow-catalogue/0.1',workflows:[input.workflow]},
    {pins:{...pins,workflows:{neurophilosopher:pins.workflows.neurophilosopher}}});
  return {catalogue,pin,archive,publication,verification:expectedVerification};
}
const adapterInstructions="EXPERIMENTAL CONNECTOR FILE DELIVERY: this response includes original ZIP and publication attachments through standard MCP embedded resources. ChatGPT may ask the person to approve file materialization. Use the resulting LOCAL attached files in the ordinary Python tool; do not fetch package URLs from Python, switch to Work, ask for a manual upload, or copy code/base64 through model text. If files do not materialize, stop and disclose the delivery failure. The original package bytes and identities are unchanged. The attached publication is an embedded transport copy supplied by this server, NOT independent retrieval. Read the exact tagged verification_url with the ordinary web/reference tool. Compare its selected package identity, archive size/hash and COMPLETE files map with the attached original publication; disclose any web extraction layer. Never hash a web summary as original bytes. If independent verification is unavailable or any facts differ, stop before writing or running any package member. Apply EVERY package_download.verification_gate assertion using the actual local ZIP/publication bytes, before ANY extraction or supplied code execution. After safe in-memory inspection and all pin/independent-publication checks pass, materialize the files and call verify_published_release before other supplied helpers. Read RUNTIME.md, SKILL.md, PAPER_WORKFLOW.md, PROCEDURE.md, ORIGINAL_INSTRUCTIONS_V32.md, REFERENCE_ACCESS.md and EXPORT.md. Their HTTPS instructions describe the legacy transport; bytes have already arrived as verified attachments. All verification, scientific restrictions, stage retention, standard saving and exact-checker reopening remain mandatory. Never rewrite a packaged helper. For new work, use the reference_selection already returned; do not start a second one. For recovery, use only the saved run.tool_id and exact run.package_version, do not start a workflow or select Canon. An unavailable exact checker must stop recovery. Keep bootstrap verification receipts outside the package. This prototype serves only Neurophilosopher; it does not establish other tools or accounts.";

export function registerPrototypeWorkflowTools(server:McpServer,references:AssessmentReferenceSessions,prepared=preparePrototypeDelivery(),origin="http://127.0.0.1") {
  const {catalogue,pin,archive,publication}=prepared;
  const annotations={readOnlyHint:true,destructiveHint:false,openWorldHint:false};
  const response=(value:unknown,attach=false)=>{
    const obj=attach ? {...value as object,instructions:adapterInstructions,file_delivery:{
      transport:'mcp.embedded-resource',prototype:true,independent_verification_required:true,publication_sha256:staged.publication_sha256,
      local_archive:'wfi-neurophilosopher.zip',local_publication:'workflow-release-manifest.json'}} : value;
    return {content:[{type:'text' as const,text:JSON.stringify(obj)},...(attach ? [
      {type:'resource' as const,resource:{uri:origin+'/embedded/wfi-neurophilosopher.zip',mimeType:'application/zip',blob:archive.toString('base64')}},
      {type:'resource' as const,resource:{uri:origin+'/embedded/workflow-release-manifest.json',mimeType:'application/json',text:publication.toString('utf8')}}
    ]:[])]};
  };
  const wrap=async(f:()=>unknown|Promise<unknown>,attach=false)=>{try{return response(await f(),attach);}catch{return {isError:true,content:[{type:'text' as const,text:'Exact prototype workflow/package unavailable; no newer checker or file substituted.'}]};}};
  server.registerTool('list_wfi_workflows',{title:'Choose or recover a prototype WFI workflow',
    description:'List the experimental Neurophilosopher workflow. For reopening an attached saved assessment, read its run.tool_id and exact run.package_version, then supply workflow_id and package_version. Returns the exact original checker ZIP and publication as host-materialized attachments; no new workflow or Canon selection. Never substitute latest or send assessment text.',
    inputSchema:z.object({workflow_id:z.string().max(80).optional(),package_version:z.string().max(150).optional()}).strict(),annotations},
    async input=>wrap(()=>{
      if(input.workflow_id===undefined&&input.package_version===undefined)return catalogue.list();
      if(input.workflow_id!=='neurophilosopher' || input.package_version!==pin.package_version)throw Error('Unavailable exact prototype package');
      return catalogue.package(input.workflow_id,input.package_version);
    },input.workflow_id!==undefined||input.package_version!==undefined));
  server.registerTool('start_wfi_workflow',{title:'Start prototype Neurophilosopher',
    description:'Start a NEW Neurophilosopher assessment. Deliver the unchanged reviewed ZIP and publication as MCP embedded-resource attachments, not Python HTTPS. The publication attachment is a transport copy; independently read its exact tagged verification URL using the web tool before code execution. Approve ordinary file materialization if prompted. Verify the local archive and all members against committed pins AND the independent tagged publication read using the web tool before extraction/code. Follow all six stages, retain stage files, use original standard save/reopen helpers. No assessment text is accepted.',
    inputSchema:z.object({workflow_id:z.literal('neurophilosopher')}).strict(),annotations},async({workflow_id})=>wrap(async()=>{
      const start=catalogue.start(workflow_id);
      try{return {...start,reference_selection:await references.start()};}
      catch{return {...start,reference_selection:null,reference_error:'Public references unavailable; no substitution. Follow the workflow non-WFF source policy.'};}
    },true));
  server.registerTool('read_wfi_workflow_file',{title:'Inspect a prototype workflow file',
    description:'Bounded inspection of one original pinned workflow file. Prefer the actual delivered package attachments for code; do not reconstruct supplied helpers through text.',
    inputSchema:z.object({workflow_id:z.literal('neurophilosopher'),workflow_digest:z.string().regex(/^[a-f0-9]{64}$/),file:z.string().max(160),first_section:z.number().int().positive()}).strict(),annotations},
    async input=>wrap(()=>catalogue.read(input)));
}
