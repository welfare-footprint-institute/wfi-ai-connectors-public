// Local test bridge: actual SDK/HTTP with deliberately unavailable synthetic Canon.
// Never used by the production container; prints responses only to its local caller.
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {startAssessmentHttp} from '../dist/assessment-http.js';
import {WorkflowCatalogue} from '../dist/workflow-mcp.js';
import {committedWorkflowPins} from '../dist/workflow-pins.js';
import {AuditLog} from '../dist/audit-log.js';
const catalogue=JSON.parse(await readFile(process.argv[2],'utf8'));
const server=await startAssessmentHttp({workflows:new WorkflowCatalogue(catalogue,{pins:committedWorkflowPins()}),
  fetcher:async()=>{throw new Error('Synthetic reference unavailability in local integration check');},audit:new AuditLog(()=>{})});
const client=new Client({name:'local-pinned-pilot-check',version:'0.1'});
await client.connect(new StreamableHTTPClientTransport(new URL(server.origin+'/mcp')));
process.stdout.write(JSON.stringify({ready:true,tools:(await client.listTools()).tools.map(t=>t.name)})+'\n');
try {
  for await (const line of createInterface({input:process.stdin})) {
    const request=JSON.parse(line);
    if(request.close)break;
    const result=await client.callTool(request);
    process.stdout.write(JSON.stringify(result)+'\n');
  }
} finally {await client.close();await server.close();}
