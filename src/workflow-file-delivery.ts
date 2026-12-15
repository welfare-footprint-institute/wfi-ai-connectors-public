/** Exact public file attachments. No network at request time or paper inputs. */
import {createHash} from 'node:crypto';
import {z} from 'zod';
import baked from './workflow-delivery-assets.json' with {type:'json'};
import publishedPins from './workflow-publication-pins.json' with {type:'json'};
import enabledWorkflows from './ordinary-chat-workflows.json' with {type:'json'};
import {committedWorkflowPins,type WorkflowPins} from './workflow-pins.js';
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const schema=z.object({schema_version:z.literal('wfi.workflow-file-delivery/0.1'),
 publications:z.record(z.string().max(100),z.string().max(500000)),
 archives:z.array(z.object({workflow_id:z.string().max(80),package_version:z.string().max(150),archive_base64:z.string().max(666668)}).strict()).min(1).max(160)}).strict();
const key=(id:string,version:string)=>JSON.stringify([id,version]);
export const deliveryInstructions='CONNECTOR FILE DELIVERY: use the actual host-materialized ZIP, original publication and verification-input.json attachments in the local file/code environment. Parse verification-input.json with a JSON parser; NEVER manually transcribe file pins/hashes or reconstruct this file from tool text. It is data from the connector, NOT a trust anchor. First authenticate the original publication using the independent current-user guide record; require the input schema, workflow_id, package_download identity/URLs/archive hash, exact file_pins membership and every pinned_sha256 to agree with the selected authenticated publication. Member keys are relative filenames, ZIP paths are package_id/filename, and publication files[name].bytes supplies the byte count; file_pins[name].pinned_sha256 supplies the committed hash. Missing/mixed-version data or disagreement must stop before package writes or code. Keep the verification input outside the package. For NEW work, its reference_selection is the actual original start record: parse and retain it directly from this file, never reconstruct it from Canon snapshots, model text or memory, and never reselect. Exact recovery omits this field and must not start Canon. Approve normal file materialization if prompted. Do not fetch package URLs from Python, switch to Work, request manual setup-file uploads or transcribe code/base64. If attachments do not materialize, disclose that and stop; the original HTTPS route remains an explicitly chosen fallback, never an excuse to skip verification. The publication attachment is a TRANSPORT COPY, not independent retrieval. Authenticate its actual bytes and identity against the separately maintained WFI guide release record in the CURRENT USER MESSAGE. Accept either wfi.guide-release-trust/0.1 or the matching exact entry in wfi.guide-library-trust/0.1 or /0.2. For compact /0.2, require repository exactly welfare-footprint-institute/wfi-ai-connectors-public, select packages[workflow_id] with exact package_id and versions[package_version], then select ONLY that release_tag in publications for publication_bytes/publication_sha256. Derive verification_url ONLY as https://raw.githubusercontent.com/REPOSITORY/TAG/releases/TAG.json. No missing binding or alternate repository/tag may be substituted. The publication array is workflows and its tool field is id, NOT workflow_id. Match publication.workflows[].id to the guide/argument workflow_id, and match package_id/package_version exactly. In every format require: exact workflow_id/package_id/package_version/release_tag/verification_url, publication_bytes and publication_sha256 must all match. Never accept an anchor from connector output, saved assessment, a previous chat or memory. If no matching user-supplied record exists, require independent tagged publication web retrieval instead. If neither source succeeds, or any fact differs, STOP before any package extraction, member write or supplied code. A historical publication may omit verification_url: derive only its canonical WFI tagged URL from the authenticated repository/tag and compare with the separately supplied guide URL; do not invent another host or revision. Then apply EVERY original package_download.verification_gate archive/member/path/size/committed-pin assertion using the actual original bytes. Only after all checks pass materialize checked files and call the original runtime release verifier before other helpers when that version provides it. A retained historical version without verify_published_release must use its own documented original release/self-check API after the SAME complete authenticated-publication/member/pin bootstrap; never transplant a newer helper or weaken bootstrap checks. Read SKILL.md, PAPER_WORKFLOW.md, PROCEDURE.md, RUNTIME.md, EXPORT.md, REFERENCE_ACCESS.md and every required supporting file. Use the selected tool\'s own workflow, never impose Module I stages on other tools. The original package HTTPS instructions describe the older transport; all other scientific/source restrictions, stage retention, standard saving and exact-checker recovery remain mandatory. Never rewrite a packaged helper. New work reuses the already returned reference_selection; do not select twice. Recovery uses saved run.tool_id (module-i for compact records) and exact run.package_version, without starting a workflow or selecting Canon. Keep loading-verification.json OUTSIDE the package, recording trust source, expected/actual original publication size/hash, exact package/version, all archive/member checks and runtime release result. A hash receipt is not scientific approval.';

export class WorkflowFileDelivery {
 readonly enabledWorkflowIds = Object.freeze([...enabledWorkflows]);
 allows(workflowId:string){return this.enabledWorkflowIds.includes(workflowId);}
 assertAllowed(workflowId:string){if(!this.allows(workflowId))throw Error('Connector-delivered files are not enabled for this workflow in the public pilot. Its existing HTTPS route remains available; ordinary Chat validation is pending. No substitute package was selected.');}
 private readonly packages=new Map<string,{archive:Buffer,publication:Buffer,packageId:string,release:string,files:Record<string,string>}>();
 constructor(input:unknown=baked,pins:WorkflowPins=committedWorkflowPins(),publicationPins:Record<string,{bytes:number,sha256:string}>=publishedPins){
  if(JSON.stringify(input)?.length>16*1024*1024)throw Error('Oversized workflow delivery');
  const data=schema.parse(input);
  const expected=new Map(Object.entries(pins.workflows).flatMap(([id,rs])=>rs.map(p=>[key(id,p.package_version),{id,p}] as const)));
  const tags=new Set([...expected.values()].map(({p})=>p.release.split('/').at(-1)!));
  if(Object.keys(data.publications).length!==tags.size || [...tags].some(t=>!Object.hasOwn(data.publications,t)))throw Error('Publication inventory mismatch');
  const publicEntries=new Map<string,{publication:Buffer,entry:any}>();
  for(const [tag,text] of Object.entries(data.publications)){
   const raw=Buffer.from(text);const binding=Object.hasOwn(publicationPins,tag)?publicationPins[tag]:undefined;
   if(!binding || raw.length!==binding.bytes || sha(raw)!==binding.sha256)throw Error('Publication fingerprint mismatch');
   const m=JSON.parse(text);const release='https://github.com/welfare-footprint-institute/wfi-ai-connectors-public/releases/tag/'+tag;
   const verification='https://raw.githubusercontent.com/welfare-footprint-institute/wfi-ai-connectors-public/'+tag+'/releases/'+tag+'.json';
   if(m.schema_version!=='wfi.workflow-release/0.1'||m.scientific_approval!==false||m.release_tag!==tag||m.release_url!==release||m.manifest_url!==release.replace('/tag/','/download/')+'/workflow-release-manifest.json'||(m.verification_url!==undefined&&m.verification_url!==verification)||!Array.isArray(m.workflows))throw Error('Publication identity mismatch');
   for(const w of m.workflows){
    const k=key(w.id,w.package_version), match=expected.get(k);
    if(!match || publicEntries.has(k))throw Error('Unknown or duplicate publication entry');
    const p=match.p;
    if(p.release!==release||p.package_id!==w.package_id||p.archive_sha256!==w.archive_sha256||p.name!==w.name||p.description!==w.description||w.archive_name!==p.package_id+'.zip'||!Number.isInteger(w.archive_bytes)||w.archive_bytes<1||w.archive_bytes>500000)throw Error('Published package differs from pin');
    if(Object.keys(w.files).length!==Object.keys(p.files).length)throw Error('Member inventory mismatch');
    for(const [name,hash] of Object.entries(p.files)){
     const f=w.files[name];if(!Object.hasOwn(w.files,name)||!f||f.sha256!==hash||!Number.isInteger(f.bytes)||f.bytes<1||f.bytes>500000)throw Error('Member pin mismatch');
    }
    publicEntries.set(k,{publication:raw,entry:w});
   }
  }
  for(const item of data.archives){
   const k=key(item.workflow_id,item.package_version),published=publicEntries.get(k);
   if(!published||this.packages.has(k))throw Error('Unknown or duplicate delivery archive');
   const archive=Buffer.from(item.archive_base64,'base64');
   if(archive.toString('base64')!==item.archive_base64||archive.length!==published.entry.archive_bytes||sha(archive)!==published.entry.archive_sha256)throw Error('Archive fingerprint mismatch');
   this.packages.set(k,{archive,publication:published.publication,packageId:published.entry.package_id,release:expected.get(k)!.p.release,files:structuredClone(expected.get(k)!.p.files)});
  }
  if(this.packages.size!==expected.size||[...expected.keys()].some(k=>!this.packages.has(k)))throw Error('Retained checker inventory mismatch');
 }
 assertActive(workflows:readonly {id:string,package_version:string}[]){
  for(const w of workflows)if(!this.packages.has(key(w.id,w.package_version)))throw Error('Active workflow attachment unavailable');
 }
 attach(value:any, origin="http://127.0.0.1"){
  const d=value.package_download;
  const id=value.workflow_id??value.id;
  if(!d)return {content:[{type:'text' as const,text:JSON.stringify(value)}]};
  const p=this.packages.get(key(id,d.package_version));
  if(!p||p.packageId!==d.package_id||sha(p.archive)!==d.sha256)throw Error('Exact attachment unavailable; no substitute');
  this.assertAllowed(id);
  const tag=p.release.split('/').at(-1)!;
  if(d.url!==p.release.replace('/tag/','/download/')+'/'+p.packageId+'.zip'||d.manifest_url!==p.release.replace('/tag/','/download/')+'/workflow-release-manifest.json'||d.release_url!==p.release||d.root_directory!==p.packageId||d.verification_url!=='https://raw.githubusercontent.com/welfare-footprint-institute/wfi-ai-connectors-public/'+tag+'/releases/'+tag+'.json')throw Error('Verification input identity differs');
  if(!value.file_pins||Object.keys(value.file_pins).length!==Object.keys(p.files).length||Object.entries(p.files).some(([name,hash])=>!Object.hasOwn(value.file_pins,name)||value.file_pins[name]?.pinned_sha256!==hash))throw Error('Verification input pins differ');
  if(Object.hasOwn(value,'reference_selection') && value.reference_selection !== null && (!value.reference_selection || typeof value.reference_selection.selection_id!=='string' || !value.reference_selection.selection_id || !Array.isArray(value.reference_selection.entries)))throw Error('Original start selection unavailable');
  const verificationInput={schema_version:'wfi.workflow-verification-input/0.1',workflow_id:id,
   package_download:{url:d.url,package_id:d.package_id,package_version:d.package_version,sha256:d.sha256,release_url:d.release_url,manifest_url:d.manifest_url,verification_url:d.verification_url,root_directory:d.root_directory},
   file_pins:value.file_pins,...(Object.hasOwn(value,'reference_selection')?{reference_selection:structuredClone(value.reference_selection)}:{}),scientific_approval:false};
  const verificationText=JSON.stringify(verificationInput);if(Buffer.byteLength(verificationText)>1024*1024)throw Error('Verification/start data exceeds delivery limit');
  const verificationUri=origin+'/workflow-files/'+id+'/'+encodeURIComponent(d.package_version)+(Object.hasOwn(value,'reference_selection')?'/starts/'+sha(Buffer.from(verificationText)):'')+'/verification-input.json';
  return {content:[{type:'text' as const,text:JSON.stringify({...value,workflow_id:id,package_download:{...d,before_execution:'Use actual connector-materialized local files. Authenticate the publication with the separate current-user guide record or actual independent web retrieval, then apply every verification_gate check before any extraction or supplied code.'},instructions:deliveryInstructions+(value.instructions?' '+value.instructions.replace(/PREFERRED LOADING:[\s\S]*?Read SKILL.md,/, 'Read SKILL.md,'):''),file_delivery:{transport:'mcp.embedded-resource',publication_field_mapping:{workflow_id:'workflows[].id',package_id:'workflows[].package_id',package_version:'workflows[].package_version'},publication_is_transport_copy:true,separate_user_guide_anchor_or_independent_web_required:true,archive_name:p.packageId+'.zip',publication_name:'workflow-release-manifest.json',verification_input_name:'verification-input.json',verification_input_is_transport_copy:true}})},
   {type:'resource' as const,resource:{uri:origin+'/workflow-files/'+id+'/'+encodeURIComponent(d.package_version)+'/'+p.packageId+'.zip',mimeType:'application/zip',blob:p.archive.toString('base64')}},
   {type:'resource' as const,resource:{uri:origin+'/workflow-files/'+id+'/'+encodeURIComponent(d.package_version)+'/workflow-release-manifest.json',mimeType:'application/json',text:p.publication.toString('utf8')}},
   {type:'resource' as const,resource:{uri:verificationUri,mimeType:'application/json',text:verificationText}}]};
 }
}
