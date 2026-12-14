import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const origin=process.argv[2] ?? 'http://127.0.0.1:18876';
const child=process.argv[2] ? null : spawn(process.execPath,['dist/file-delivery-prototype.js'],{
  env:{...process.env,PORT:'18876'},stdio:['ignore','ignore','pipe']});
const sha=b=>createHash('sha256').update(b).digest('hex');
let client;
try {
  for(let n=0;;n++) {
    try {const response=await fetch(origin+'/healthz');assert.equal(response.status,200);break;}
    catch(e){if(n===40)throw e;await new Promise(r=>setTimeout(r,100));}
  }
  client=new Client({name:'WFI protocol preflight',version:'0.0.1'});
  await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp')));
  const tools=await client.listTools();assert.ok(tools.tools.some(t=>t.name==='wfi_file_delivery_probe'));
  assert.ok(tools.tools.some(t=>t.name==='start_wfi_workflow'));
  for(const representation of ['embedded','link','text']) {
    const r=await client.callTool({name:'wfi_file_delivery_probe',arguments:{representation}});
    assert.ok(!r.isError);const receipt=JSON.parse(r.content[0].text);
    if(representation==='embedded') {
      assert.equal(r.content[1].type,'resource');
      const raw=Buffer.from(r.content[1].resource.blob,'base64');
      assert.equal(raw.length,receipt.archive_bytes);assert.equal(sha(raw),receipt.archive_sha256);
      assert.equal(sha(Buffer.from(r.content[2].resource.text)),receipt.marker_sha256);
    } else if(representation==='link') {
      assert.equal(r.content[1].type,'resource_link');
      const response=await fetch(r.content[1].uri);assert.equal(response.status,200);
      assert.equal(sha(Buffer.from(await response.arrayBuffer())),receipt.archive_sha256);
    } else assert.equal(sha(Buffer.from(r.content[1].text)),receipt.marker_sha256);
  }
  const invalid=await client.callTool({name:'wfi_file_delivery_probe',arguments:{representation:'arbitrary'}});
  assert.equal(invalid.isError,true);
  assert.equal((await fetch(origin+'/not-listed')).status,404);
  console.log(JSON.stringify({protocol_checks:'passed',representations:['embedded','link','text'],
    origin,host_file_materialization:'not tested by this preflight'}));
} finally {await client?.close();child?.kill();}
