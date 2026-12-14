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
const tag='workflow-pilot-2026-12-10.2';
function fixture(){
 const pins=committedWorkflowPins();pins.workflows={neurophilosopher:pins.workflows.neurophilosopher};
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
it('integrates five existing tools: listing has no attachments, exact recovery has real files and no Canon, new start selects once',async()=>{
 const {pins,input}=fixture();const delivery=new WorkflowFileDelivery(input,pins);
 const catalogue=new WorkflowCatalogue({schema_version:'wfi.workflow-catalogue/0.1',workflows:[source.workflow]},{pins});
 const start=vi.fn(async()=>({selection_id:'fixture'}));
 const server=new McpServer({name:'shared delivery',version:'0'});registerWorkflowTools(server,catalogue,{start} as unknown as AssessmentReferenceSessions,delivery,'https://example.test');
 const client=new Client({name:'test',version:'0'});const [a,b]=InMemoryTransport.createLinkedPair();await Promise.all([server.connect(b),client.connect(a)]);
 try{
  expect((await client.callTool({name:'list_wfi_workflows',arguments:{}})).content).toHaveLength(1);
  const exact:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:source.workflow.package_version,delivery_mode:'attachments'}});
  expect(start).not.toHaveBeenCalled();expect(exact.content).toHaveLength(3);
  expect(exact.content[1].resource.uri).toMatch(/^https:\/\/example.test\//);
  expect(Buffer.from(exact.content[1].resource.blob,'base64')).toEqual(Buffer.from(source.archive_base64,'base64'));
  expect(exact.content[2].resource.text).toBe(source.publication_text);
  expect(JSON.parse(exact.content[0].text).instructions).toContain('CURRENT USER MESSAGE');
  expect(JSON.parse(exact.content[0].text).file_delivery.publication_field_mapping.workflow_id).toBe('workflows[].id');
  const legacy:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:source.workflow.package_version}});
  expect(legacy.content).toHaveLength(1);expect(JSON.parse(legacy.content[0].text).file_delivery).toBeUndefined();expect(start).not.toHaveBeenCalled();
  const wrong:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:'latest'}});
  expect(wrong.isError).toBe(true);expect(wrong.content).toHaveLength(1);expect(start).not.toHaveBeenCalled();
  const fresh:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher',delivery_mode:'attachments'}});
  expect(fresh.content).toHaveLength(3);expect(start).toHaveBeenCalledTimes(1);
  const legacyStart:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher'}});
  expect(legacyStart.content).toHaveLength(1);expect(start).toHaveBeenCalledTimes(2);
 }finally{await client.close();await server.close();}
});
