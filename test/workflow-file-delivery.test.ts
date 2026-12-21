import {expect,it,vi} from 'vitest';
import {createHash} from 'node:crypto';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {WorkflowFileDelivery} from '../src/workflow-file-delivery.js';
import {WorkflowCatalogue,registerWorkflowTools} from '../src/workflow-mcp.js';
import {committedWorkflowPins} from '../src/workflow-pins.js';
import source from '../src/file-delivery-workflow-assets.json' with {type:'json'};
import type {AssessmentReferenceSessions} from '../src/assessment-mcp.js';
import enabled from '../src/ordinary-chat-workflows.json' with {type:'json'};
const tag='workflow-pilot-2026-12-10.2';
function fixture(){
 // This fixture contains just the archived December 10 package, even after newer releases.
 const pins=committedWorkflowPins();
 const archived=pins.workflows.neurophilosopher.filter(p=>p.package_version===source.workflow.package_version);
 expect(archived).toHaveLength(1);
 expect(archived[0].release.endsWith('/'+tag)).toBe(true);
 pins.workflows={neurophilosopher:archived};
 const input={schema_version:'wfi.workflow-file-delivery/0.1',publications:{[tag]:source.publication_text},archives:[{workflow_id:'neurophilosopher',package_version:source.workflow.package_version,archive_base64:source.archive_base64}]};
 return {pins,input};
}
it('rejects missing baked delivery, tampered original bytes, fake publications and incomplete inventories',()=>{
 const {pins,input}=fixture();expect(()=>new WorkflowFileDelivery(null,pins)).toThrow();
 const delivery=new WorkflowFileDelivery(input,pins);delivery.assertActive([{id:'neurophilosopher',package_version:source.workflow.package_version}]);
 expect(()=>delivery.assertActive([{id:'module-i',package_version:'absent'}])).toThrow();
 for(const mutate of [(d:any)=>d.archives[0].archive_base64=Buffer.from('bad').toString('base64'),(d:any)=>d.publications[tag]+=' ',(d:any)=>d.archives.push(d.archives[0]),(d:any)=>d.archives=[],(d:any)=>d.archives[0].package_version='latest']){
  const changed=structuredClone(input);mutate(changed);expect(()=>new WorkflowFileDelivery(changed,pins)).toThrow();
 }
 const bad=structuredClone(input);const m=JSON.parse(bad.publications[tag]);m.workflows[0].files['SKILL.md'].sha256='0'.repeat(64);bad.publications[tag]=JSON.stringify(m);
 const forged={[tag]:{bytes:Buffer.byteLength(bad.publications[tag]),sha256:createHash('sha256').update(bad.publications[tag]).digest('hex')}};
 expect(()=>new WorkflowFileDelivery(bad,pins,forged)).toThrow('Member pin mismatch');
});
it('restricts ordinary Chat attachments before Canon selection while retaining the other HTTPS routes',async()=>{
 const {pins,input}=fixture();const delivery=new WorkflowFileDelivery(input,pins);
 expect(new Set(enabled).size).toBe(enabled.length);
 expect(enabled.every(id=>Object.hasOwn(committedWorkflowPins().workflows,id))).toBe(true);
 expect(enabled).toHaveLength(10);
 expect([...enabled].sort()).toEqual(Object.keys(committedWorkflowPins().workflows).sort());
 for(const id of enabled) expect(delivery.allows(id)).toBe(true);
 const selected={...source.workflow,id:'unlisted-workflow'};
 const catalogue={list:()=>({workflows:[selected,source.workflow]}),start:()=>selected,package:()=>selected} as unknown as WorkflowCatalogue;
 const start=vi.fn(async()=>({selection_id:'fixture',entries:[]}));
 const server=new McpServer({name:'selective delivery',version:'0'});
 registerWorkflowTools(server,catalogue,{start} as unknown as AssessmentReferenceSessions,delivery);
 const client=new Client({name:'test',version:'0'});const [a,b]=InMemoryTransport.createLinkedPair();await Promise.all([server.connect(b),client.connect(a)]);
 try{
  for(const name of ['start_wfi_workflow','list_wfi_workflows']){
   const args=name==='list_wfi_workflows'?{workflow_id:'unlisted-workflow',package_version:'retained',delivery_mode:'attachments'}:{workflow_id:'unlisted-workflow',delivery_mode:'attachments'};
   const denied:any=await client.callTool({name,arguments:args});expect(denied.isError).toBe(true);expect(denied.content).toHaveLength(1);expect(denied.content[0].text).toContain('not enabled');expect(start).not.toHaveBeenCalled();
  }
  const menu:any=await client.callTool({name:'list_wfi_workflows',arguments:{}});expect(JSON.parse(menu.content[0].text).workflows).toHaveLength(2);expect(JSON.parse(menu.content[0].text).ordinary_chat_file_delivery.pilot_workflow_ids).toEqual(enabled);
  const legacy:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'unlisted-workflow'}});expect(legacy.isError).not.toBe(true);expect(legacy.content).toHaveLength(1);expect(start).toHaveBeenCalledTimes(1);
 }finally{await client.close();await server.close();}
});
it('integrates five existing tools: listing has no attachments, exact recovery has real files and no Canon, new start selects once',async()=>{
 const {pins,input}=fixture();const delivery=new WorkflowFileDelivery(input,pins);
 const catalogue=new WorkflowCatalogue({schema_version:'wfi.workflow-catalogue/0.1',workflows:[source.workflow]},{pins});
 const start=vi.fn(async()=>({selection_id:'fixture',entries:[]}));
 const server=new McpServer({name:'shared delivery',version:'0'});registerWorkflowTools(server,catalogue,{start} as unknown as AssessmentReferenceSessions,delivery,'https://example.test');
 const client=new Client({name:'test',version:'0'});const [a,b]=InMemoryTransport.createLinkedPair();await Promise.all([server.connect(b),client.connect(a)]);
 try{
  expect((await client.callTool({name:'list_wfi_workflows',arguments:{}})).content).toHaveLength(1);
  const exact:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:source.workflow.package_version,delivery_mode:'attachments'}});
  expect(start).not.toHaveBeenCalled();expect(exact.content).toHaveLength(4);
  expect(exact.content[1].resource.uri).toMatch(/^https:\/\/example.test\//);
  expect(Buffer.from(exact.content[1].resource.blob,'base64')).toEqual(Buffer.from(source.archive_base64,'base64'));
  expect(exact.content[2].resource.text).toBe(source.publication_text);
  const verification=JSON.parse(exact.content[3].resource.text);
  expect(verification.schema_version).toBe('wfi.workflow-verification-input/0.1');
  expect(verification.workflow_id).toBe('neurophilosopher');
  expect(verification.package_download.package_version).toBe(source.workflow.package_version);
  expect(verification.file_pins).toEqual(JSON.parse(exact.content[0].text).file_pins);
  const originalDownload=JSON.parse(exact.content[0].text).package_download;
  const scalarIdentity=Object.fromEntries(Object.entries(originalDownload).filter(([field,value])=>typeof value==='string'&&field!=='before_execution'));
  expect(verification.package_download).toEqual(scalarIdentity);
  expect(JSON.parse(exact.content[0].text).instructions).toContain('NEVER manually transcribe');
  const mixed=JSON.parse(exact.content[0].text);mixed.file_pins['source.json'].pinned_sha256='0'.repeat(64);
  expect(()=>delivery.attach(mixed)).toThrow('Verification input pins differ');
  const extra=JSON.parse(exact.content[0].text);extra.file_pins['extra.md']={pinned_sha256:'0'.repeat(64)};
  expect(()=>delivery.attach(extra)).toThrow('Verification input pins differ');
  for(const mutate of [(d:any)=>delete d.file_pins,(d:any)=>d.file_pins=null,(d:any)=>delete d.file_pins['source.json']]){
   const missing=JSON.parse(exact.content[0].text);mutate(missing);expect(()=>delivery.attach(missing)).toThrow('Verification input pins differ');
  }
  for(const mutate of [(d:any)=>delete d.package_download.manifest_url,(d:any)=>delete d.package_download.url,(d:any)=>d.package_download.url='https://example.test/other.zip',(d:any)=>d.package_download.manifest_url='https://example.test/other.json',(d:any)=>d.package_download.root_directory='wfi-other',(d:any)=>d.package_download.release_url='https://example.test/other',(d:any)=>d.package_download.verification_url+='?other=1']){
   const wrong=JSON.parse(exact.content[0].text);mutate(wrong);expect(()=>delivery.attach(wrong)).toThrow('Verification input identity differs');
  }
  const wrongVersion=JSON.parse(exact.content[0].text);wrongVersion.package_download.package_version='wfi-neurophilosopher/absent';expect(()=>delivery.attach(wrongVersion)).toThrow('Exact attachment unavailable');
  const wrongTool=JSON.parse(exact.content[0].text);wrongTool.workflow_id='module-i';expect(()=>delivery.attach(wrongTool)).toThrow('Exact attachment unavailable');
  expect(JSON.parse(exact.content[0].text).instructions).toContain('CURRENT USER MESSAGE');
  expect(JSON.parse(exact.content[0].text).file_delivery.publication_field_mapping.workflow_id).toBe('workflows[].id');
  const legacy:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:source.workflow.package_version}});
  expect(legacy.content).toHaveLength(1);expect(JSON.parse(legacy.content[0].text).file_delivery).toBeUndefined();expect(start).not.toHaveBeenCalled();
  const wrong:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:'latest'}});
  expect(wrong.isError).toBe(true);expect(wrong.content).toHaveLength(1);expect(start).not.toHaveBeenCalled();
  const fresh:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher',delivery_mode:'attachments'}});
  expect(fresh.content).toHaveLength(4);expect(start).toHaveBeenCalledTimes(1);
  const startData=JSON.parse(fresh.content[3].resource.text);expect(startData.reference_selection).toEqual({selection_id:'fixture',entries:[]});
  expect(fresh.content[3].resource.uri).toMatch(/\/starts\/[a-f0-9]{64}\/verification-input.json$/);
  expect(verification).not.toHaveProperty('reference_selection');
  start.mockResolvedValueOnce({selection_id:'another',entries:[]});
  const second:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher',delivery_mode:'attachments'}});
  expect(second.content[3].resource.uri).not.toBe(fresh.content[3].resource.uri);
  expect(JSON.parse(second.content[3].resource.text).reference_selection.selection_id).toBe('another');
  for(const reference_selection of [{selection_id:'',entries:[]},{selection_id:1,entries:[]},{selection_id:'bad',entries:'bad'}]){
   const malformed=JSON.parse(fresh.content[0].text);malformed.reference_selection=reference_selection;expect(()=>delivery.attach(malformed)).toThrow('Original start selection unavailable');
  }
  const oversized=JSON.parse(fresh.content[0].text);oversized.reference_selection.padding='x'.repeat(1024*1024);expect(()=>delivery.attach(oversized)).toThrow('exceeds delivery limit');
  start.mockRejectedValueOnce(new Error('synthetic reference outage'));
  const unavailable:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher',delivery_mode:'attachments'}});
  expect(unavailable.isError).not.toBe(true);expect(unavailable.content).toHaveLength(4);
  expect(JSON.parse(unavailable.content[3].resource.text).reference_selection).toBeNull();
  expect(JSON.parse(unavailable.content[0].text).reference_error).toBe('synthetic reference outage');
  expect(JSON.parse(unavailable.content[0].text).reference_limit).toContain('Do not claim a complete scientific assessment');

  const legacyStart:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher'}});
  expect(legacyStart.content).toHaveLength(1);expect(start).toHaveBeenCalledTimes(4);
 }finally{await client.close();await server.close();}
});
