import { createHash } from 'node:crypto';
import { expect,it,vi } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { preparePrototypeDelivery,registerPrototypeWorkflowTools } from '../src/prototype-workflow-delivery.js';
import staged from '../src/file-delivery-workflow-assets.json' with {type:'json'};
import type { AssessmentReferenceSessions } from '../src/assessment-mcp.js';

it('retains the exact reviewed public archive, publication and seventeen file pins',()=>{
  const p=preparePrototypeDelivery();
  expect(p.archive.length).toBe(40750);expect(p.publication.length).toBe(3835);
  expect(p.catalogue.pinned).toBe(true);
  expect(Object.keys(p.catalogue.start('neurophilosopher').file_pins)).toHaveLength(17);
});
it('refuses changed binary, original publication or instructions even with recomputed local metadata',()=>{
  const archive=structuredClone(staged);archive.archive_base64=Buffer.from('changed').toString('base64');
  expect(()=>preparePrototypeDelivery(archive)).toThrow('mismatch');
  const publication=structuredClone(staged);publication.publication_text+=' ';
  publication.publication_sha256=createHash('sha256').update(publication.publication_text).digest('hex');
  expect(()=>preparePrototypeDelivery(publication)).toThrow('mismatch');
  const instruction=structuredClone(staged);instruction.workflow.files['SKILL.md'].text+=' ';
  instruction.workflow.files['SKILL.md'].bytes++;
  instruction.workflow.files['SKILL.md'].sha256=createHash('sha256').update(instruction.workflow.files['SKILL.md'].text).digest('hex');
  expect(()=>preparePrototypeDelivery(instruction)).toThrow('pin mismatch');
});
it('attaches files only to exact lookups or starts, never selects references during recovery, and refuses another checker',async()=>{
  const start=vi.fn(async()=>({selection_id:'synthetic-reference-selection'}));
  const server=new McpServer({name:'prototype transport test',version:'0'});
  registerPrototypeWorkflowTools(server,{start} as unknown as AssessmentReferenceSessions);
  const client=new Client({name:'test',version:'0'});const [a,b]=InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(b),client.connect(a)]);
  try {
    const listing:any=await client.callTool({name:'list_wfi_workflows',arguments:{}});
    expect(listing.content).toHaveLength(1);expect(start).not.toHaveBeenCalled();
    const exact:any=await client.callTool({name:'list_wfi_workflows',arguments:{workflow_id:'neurophilosopher',package_version:'wfi-neurophilosopher/0.1.1-pilot.1'}});
    expect(exact.isError).not.toBe(true);expect(exact.content).toHaveLength(3);
    expect(exact.content[1].type).toBe('resource');expect(exact.content[1].resource.mimeType).toBe('application/zip');
    expect(Buffer.from(exact.content[1].resource.blob,'base64')).toEqual(preparePrototypeDelivery().archive);
    expect(exact.content[2].resource.text).toBe(staged.publication_text);
    expect(JSON.parse(exact.content[0].text).file_delivery.independent_verification_required).toBe(true);
    expect(JSON.parse(exact.content[0].text).instructions).toContain('CURRENT USER MESSAGE');
    expect(JSON.parse(exact.content[0].text).instructions).toContain('If neither source succeeds');
    expect(start).not.toHaveBeenCalled();
    for(const input of [{workflow_id:'wfi-neurophilosopher',package_version:'wfi-neurophilosopher/0.1.1-pilot.1'},
      {workflow_id:'neurophilosopher',package_version:'latest'},{workflow_id:'neurophilosopher'}]){
      const bad:any=await client.callTool({name:'list_wfi_workflows',arguments:input});
      expect(bad.isError).toBe(true);expect(bad.content).toHaveLength(1);
    }
    expect(start).not.toHaveBeenCalled();
    const forged:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher',trusted_guide_record:{publication_sha256:staged.publication_sha256}}});
    expect(forged.isError).toBe(true);expect(start).not.toHaveBeenCalled();
    const fresh:any=await client.callTool({name:'start_wfi_workflow',arguments:{workflow_id:'neurophilosopher'}});
    expect(fresh.content).toHaveLength(3);expect(start).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fresh.content[0].text).reference_selection.selection_id).toBe('synthetic-reference-selection');
  } finally {await client.close();await server.close();}
});
