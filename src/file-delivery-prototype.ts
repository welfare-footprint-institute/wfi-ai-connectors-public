/** Isolated diagnostic. Public reviewed workflow and synthetic bytes only; no assessment input/storage. */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { preparePrototypeDelivery, registerPrototypeWorkflowTools } from './prototype-workflow-delivery.js';
import { AssessmentReferenceSessions, registerAssessmentReferenceTools } from './assessment-mcp.js';
import { createHttpFetcher } from './fetch-canon.js';
import probe from './file-delivery-probe-assets.json' with { type: 'json' };

const port = Number(process.env.PORT ?? 8080);
const origin = process.env.RAILWAY_PUBLIC_DOMAIN
  ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : 'http://127.0.0.1:' + port;
const text = Buffer.from(probe.text);
const archive = Buffer.from(probe.archive_base64, 'base64');
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
if (sha(text) !== probe.sha256 || sha(archive) !== probe.archive_sha256) throw Error('Probe fingerprint mismatch');
const prepared=preparePrototypeDelivery();
const references=new AssessmentReferenceSessions({repository:{organization:'welfare-footprint-institute',repository:'wfi-scientific-canon-public',branch:'main'},fetcher:createHttpFetcher({timeoutMs:15000,maxBytes:500000})});
let assetRequests = 0;
const http = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, {'Content-Type':'application/json'});
    res.end(JSON.stringify({status:'ok',prototype:true,version:'0.0.3',workflows:['neurophilosopher'],asset_requests:assetRequests})); return;
  }
  if (req.method === 'GET' && (req.url === '/wfi-delivery-probe.zip' || req.url === '/marker.txt')) {
    assetRequests++;
    res.writeHead(200, {'Content-Type':req.url === '/wfi-delivery-probe.zip' ? 'application/zip':'text/plain; charset=utf-8'});
    res.end(req.url === '/wfi-delivery-probe.zip' ? archive:text); return;
  }
  if (req.url !== '/mcp') {res.writeHead(404);res.end();return;}
  const server = new McpServer({name:'WFI file delivery prototype',version:'0.0.3'}, {
    instructions:'WFI experimental connector-delivered workflow files, separate from the live connector. This prototype serves the exact public Neurophilosopher 0.1.1-pilot.1 only. For new work call start_wfi_workflow; for a saved assessment read run.tool_id and exact run.package_version, then call list_wfi_workflows with both, without a new Canon selection. The host materializes original ZIP/publication attachments after normal approval. Use these actual LOCAL files in ordinary Chat Python; do not download package URLs from Python, switch to Work or request manual uploads. The host materializes original ZIP/publication embedded attachments. The publication is a transport copy, not independent retrieval. Authenticate the complete original publication with the WFI guide release record supplied separately in the current user message: exact workflow/package/version/tag/URL, byte count and SHA-256 must match before ANY extraction or supplied code. Never use a connector-provided or saved-assessment fingerprint as that separate trust anchor. If the user record is absent, require independent tagged web retrieval instead. Then apply every original archive/member/committed-pin check. Stop if no independent anchor succeeds or any fact differs. No new exporter or code transcription. Follow the verified original six-stage workflow and its retention/save/reopen helpers. This is technical testing with fictional practice, not scientific approval. No paper text or assessment files are accepted by any server tool.'});
  registerAssessmentReferenceTools(server,references);
  registerPrototypeWorkflowTools(server,references,prepared,origin);
  server.registerResource('wfi-diagnostic-marker','wfi://diagnostic/marker.txt',{},async () => ({contents:[{
    uri:'wfi://diagnostic/marker.txt',mimeType:'text/plain',text:probe.text}]}));
  server.registerTool('wfi_file_delivery_probe',{
    title:'Test WFI connector file delivery',
    description:'Return synthetic diagnostic files using standard MCP embedded resources or resource links. Check for actual host-delivered local files, report paths and hashes. Do not copy payload text/base64 into a new file to claim host delivery. No HTTP from code is needed or requested.',
    inputSchema:z.object({representation:z.enum(['embedded','link','text']).default('embedded')}),
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}
  },async ({representation}) => {
    const receipt={prototype:true,representation,archive_name:'wfi-delivery-probe.zip',archive_bytes:archive.length,
      archive_sha256:probe.archive_sha256,marker_name:'marker.txt',marker_sha256:probe.sha256,
      next:'Inspect the code environment for host-provided files. If present, read their actual bytes and verify SHA-256 using standard-library hashing. If absent, report that native file materialization is unavailable. Do not manually copy text or base64 to fabricate a passing native-delivery result.'};
    return {content:[{type:'text' as const,text:JSON.stringify(receipt)},
      ...(representation==='embedded' ? [
        {type:'resource' as const,resource:{uri:origin+'/wfi-delivery-probe.zip',mimeType:'application/zip',blob:probe.archive_base64}},
        {type:'resource' as const,resource:{uri:origin+'/marker.txt',mimeType:'text/plain',text:probe.text}}
      ]:representation==='link' ? [
        {type:'resource_link' as const,name:'wfi-delivery-probe.zip',uri:origin+'/wfi-delivery-probe.zip',mimeType:'application/zip',size:archive.length},
        {type:'resource_link' as const,name:'marker.txt',uri:origin+'/marker.txt',mimeType:'text/plain',size:text.length}
      ]:[{type:'text' as const,text:probe.text}]) ]};
  });
  const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  res.on('close',()=>{void transport.close();void server.close();});
  try {
    const chunks:Buffer[]=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>16384){res.writeHead(413);res.end();return;}chunks.push(chunk);}
    const body=chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):undefined;
    if(body?.method==='tools/call'){const allowed=new Set(['wfi_file_delivery_probe','start_wfi_workflow','list_wfi_workflows','read_wfi_workflow_file','start_canon_assessment','read_canon_sections']);process.stdout.write(JSON.stringify({time:new Date().toISOString(),tool:allowed.has(body.params?.name)?body.params.name:'unknown_tool'})+'\n');}
    await server.connect(transport);await transport.handleRequest(req,res,body);
  }
  catch {if (!res.headersSent)res.writeHead(500);res.end();}
});
http.listen(port,'0.0.0.0');
