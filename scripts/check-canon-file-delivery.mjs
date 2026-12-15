/** Explicit read-only protocol diagnostic. Does not establish model inspection. */
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const origin=process.argv[2];if(!origin)throw Error('Provide an explicit approved test origin');
const client=new Client({name:'WFI Canon file protocol diagnostic',version:'0.5.0'});
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const call=async(name,args)=>{const r=await client.callTool({name,arguments:args});assert.notEqual(r.isError,true);return r;};
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp')));
 assert.equal((await client.listTools()).tools.length,5);
 const start=JSON.parse((await call('start_canon_assessment',{})).content[0].text);
 const minimum=['ai_use','canon_principles','terminology','module_i','analytical_architecture'];
 const ids=minimum.filter(id=>start.entries.some(e=>e.id===id)).sort(),missing=minimum.filter(id=>!ids.includes(id));assert.ok(ids.length);
 const response=await call('read_canon_sections',{selection_id:start.selection_id,delivery_mode:'files',entry_ids:ids});assert.equal(response.content.length,3);
 const metadata=JSON.parse(response.content[0].text),text=response.content[1].resource.text,snapshot=JSON.parse(text);
 const receipt=JSON.parse(response.content[2].resource.text);assert.equal(receipt.schema_version,'wfi.canon-reference-receipt/0.1');assert.deepEqual(receipt.file,metadata.file);assert.equal(receipt.selection_id,start.selection_id);assert.deepEqual(receipt.requested_entry_ids,ids);assert.deepEqual(receipt.selection,snapshot.selection);assert.equal(receipt.inspection_required,true);assert.equal(receipt.scientific_approval,'not_established');
 assert.equal(response.content[2].resource.uri,origin+'/canon-files/'+start.selection_id+'/'+metadata.file.received_text_sha256+'/'+metadata.receipt_file.name);

 assert.equal(response.content[1].resource.mimeType,'application/json');assert.equal(Buffer.byteLength(text,'utf8'),metadata.file.utf8_bytes);assert.equal(hash(text),metadata.file.received_text_sha256);
 assert.equal(response.content[1].resource.uri,origin+'/canon-files/'+start.selection_id+'/'+hash(text)+'/'+metadata.file.name);
 assert.equal(snapshot.schema_version,'wfi.canon-reference-snapshot/0.1');assert.equal(snapshot.selection_id,start.selection_id);assert.equal(snapshot.selection.revision,start.revision);assert.equal(snapshot.selection.index_received_text_sha256,start.index_received_text_sha256);
 assert.equal(snapshot.scientific_approval,'not_established');assert.deepEqual(snapshot.requested_entry_ids,ids);assert.deepEqual(snapshot.sources.map(s=>s.entry.id).sort(),ids);
 assert.equal(new Set(snapshot.sources.map(s=>s.entry.id)).size,ids.length);assert.ok(snapshot.catalogue.entries.every(e=>e.ai_accessible===true));
 const sources=[];
 for(const source of snapshot.sources){
  const entry=start.entries.find(e=>e.id===source.entry.id);assert.deepEqual(source.entry,entry);assert.equal(source.revision,start.revision);assert.equal(source.scientific_approval,'not_established');
  if(source.delivery_status==='unavailable'){assert.equal(source.content,null);sources.push({id:entry.id,review_status:entry.status,delivery_status:'unavailable'});continue;}
  assert.equal(source.delivery_status,'complete');assert.equal(source.received_utf8_bytes,Buffer.byteLength(source.content,'utf8'));assert.equal(source.received_text_sha256,hash(source.content));
  assert.equal(source.source_url,'https://raw.githubusercontent.com/'+start.repository.organization+'/'+start.repository.repository+'/'+start.revision+'/'+entry.path);
  let first=1,legacy='',count=0;
  while(first!==null){const r=await call('read_canon_sections',{selection_id:start.selection_id,entry_id:entry.id,first_section:first,section_count:3});assert.equal(r.content.length,1);const part=JSON.parse(r.content[0].text);assert.equal(part.selection_id,start.selection_id);assert.equal(part.revision,start.revision);for(const section of part.sections){legacy+=section.text;count++;}first=part.next_section;}
  assert.equal(legacy,source.content);sources.push({id:entry.id,review_status:entry.status,delivery_status:'complete',utf8_bytes:source.received_utf8_bytes,sha256:source.received_text_sha256,legacy_sections:count,cross_mode_bytes_identical:true});
 }
 for(const args of [{delivery_mode:'files',entry_ids:[randomUUID()]},{delivery_mode:'files',entry_ids:[ids[0],ids[0]]},{delivery_mode:'files',entry_ids:ids,first_section:1},{delivery_mode:'files',entry_ids:ids,paper:'REJECT_THIS_SYNTHETIC_FIELD'}]){
  const bad=await client.callTool({name:'read_canon_sections',arguments:{selection_id:start.selection_id,...args}});assert.equal(bad.isError,true);assert.equal(bad.content.length,1);
 }
 const evidence={result:'passed',origin,tools:5,revision:start.revision,selection_id:start.selection_id,index_received_text_sha256:start.index_received_text_sha256,snapshot_file:metadata.file,minimum_roles_missing:missing,sources,negative_requests:'passed',assessment_started_by_diagnostic:false,native_materialization:'not tested by this probe',source_inspection:'not established by protocol equality',scientific_approval:false};
 if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({result:'passed',tools:5,revision:start.revision,sources:sources.length,missing_roles:missing,file_bytes:metadata.file.utf8_bytes,negative_requests:'passed',native_inspection:'not tested'}));
}finally{await client.close();}
