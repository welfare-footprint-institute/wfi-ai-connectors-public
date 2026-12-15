/** Read-only transport proof; this does not assert native file materialization. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const origin=process.argv[2];if(!origin)throw Error('Provide explicit test origin');
const pins=JSON.parse(readFileSync('src/workflow-pins.json','utf8'));
const pubPins=JSON.parse(readFileSync('src/workflow-publication-pins.json','utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const client=new Client({name:'WFI shared delivery verification',version:'0.4.3'});
const enabled=JSON.parse(readFileSync('src/ordinary-chat-workflows.json','utf8'));
const results=[];let legacyCheckers=0,deniedAttachments=0;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp')));
 const tools=await client.listTools();assert.equal(tools.tools.length,5);
 const menu=await client.callTool({name:'list_wfi_workflows',arguments:{}});assert.equal(menu.content.length,1);
 assert.equal(JSON.parse(menu.content[0].text).workflows.length,10);
 for(const [id,releases] of Object.entries(pins.workflows))for(const pin of releases){
  const legacy=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:id,package_version:pin.package_version}});
  assert.notEqual(legacy.isError,true);assert.equal(legacy.content.length,1);
  assert.equal(JSON.parse(legacy.content[0].text).package_download.package_version,pin.package_version);legacyCheckers++;
  if(!enabled.includes(id)){
   const denied=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:id,package_version:pin.package_version,delivery_mode:'attachments'}});
   assert.equal(denied.isError,true);assert.equal(denied.content.length,1);assert.match(denied.content[0].text,/not enabled/);deniedAttachments++;continue;
  }

  const r=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:id,package_version:pin.package_version,delivery_mode:"attachments"}});
  assert.notEqual(r.isError,true);assert.equal(r.content.length,4);const info=JSON.parse(r.content[0].text);
  assert.equal(info.reference_selection,undefined);
  const zip=Buffer.from(r.content[1].resource.blob,'base64'),pub=Buffer.from(r.content[2].resource.text);
  const tag=pin.release.split('/').at(-1);assert.equal(pub.length,pubPins[tag].bytes);assert.equal(hash(pub),pubPins[tag].sha256);
  assert.equal(hash(zip),pin.archive_sha256);const manifest=JSON.parse(pub);
  const w=manifest.workflows.find(w=>w.id===id&&w.package_version===pin.package_version);assert.ok(w);
  assert.equal(zip.length,w.archive_bytes);
  const v=JSON.parse(r.content[3].resource.text);assert.equal(v.schema_version,'wfi.workflow-verification-input/0.1');
  assert.equal(v.workflow_id,id);assert.equal(v.package_download.package_id,pin.package_id);assert.equal(v.package_download.package_version,pin.package_version);assert.equal(v.package_download.sha256,pin.archive_sha256);assert.equal(v.package_download.release_url,pin.release);
  assert.equal(v.package_download.url,pin.release.replace('/tag/','/download/')+'/'+pin.package_id+'.zip');assert.equal(v.package_download.manifest_url,pin.release.replace('/tag/','/download/')+'/workflow-release-manifest.json');assert.equal(v.package_download.verification_url,info.package_download.verification_url);assert.equal(v.package_download.root_directory,pin.package_id);
  assert.deepEqual(v.file_pins,info.file_pins);assert.deepEqual(Object.keys(v.file_pins).sort(),Object.keys(w.files).sort());
  for(const [name,binding] of Object.entries(w.files))assert.equal(info.file_pins[name].pinned_sha256,binding.sha256);
  results.push({workflow_id:id,package_version:pin.package_version,archive_bytes:zip.length,sha256:hash(zip),members:Object.keys(w.files).length});
 }
 for(const args of [{workflow_id:'module-i',package_version:'latest'},{workflow_id:'wfi-neurophilosopher',package_version:'wfi-neurophilosopher/0.1.1-pilot.1'},{workflow_id:'module-i'},{workflow_id:'module-i',package_version:'absent',paper:'REJECT_THIS_SYNTHETIC_FIELD'}]){
  const r=await client.callTool({name:'list_wfi_workflows',arguments:args});assert.equal(r.isError,true);assert.equal(r.content.length,1);
 }
 const evidence={result:'passed',origin,tools:5,menu_workflows:10,eligible_workflows:enabled,legacy_checkers:legacyCheckers,denied_attachment_checkers:deniedAttachments,exact_archives:results,negative_lookups:'passed',native_materialization:'not tested by this probe'};
 if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({result:evidence.result,tools:5,workflows:10,attachment_checkers:results.length,legacy_checkers:legacyCheckers,denied_attachment_checkers:deniedAttachments,negative_lookups:'passed'}));
}finally{await client.close();}
