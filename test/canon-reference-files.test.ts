import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {AssessmentReferenceSessions} from '../src/assessment-mcp.js';
import {startAssessmentHttp,PUBLIC_REPOSITORY} from '../src/assessment-http.js';
import {baseIndexObject} from './fixtures.js';
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
function fixture(ids=['terminology','second','hidden']) {
 let revision='1'.repeat(40);
 const calls:string[]=[];const failures=new Set<string>();
 const index=baseIndexObject();
 index.entries=ids.map(id=>({...index.entries[0],id,path:'canon/'+id+'.md',title:id,
  status:id==='second'?'scaffold_for_scientific_review':'draft_for_scientific_review',ai_accessible:id!=='hidden'}));
 index.bundles=[{id:'all',title:'All',description:'fixture',entry_ids:ids}];
 const content=(id:string,rev:string)=>rev+':'+id+' é🌳\r\n'.repeat(150);
 const fetcher=async(url:string)=>{
  calls.push(url);
  if(url.startsWith('https://api.github.com/'))return JSON.stringify({sha:revision});
  if(url.endsWith('/canon_index.yaml'))return JSON.stringify(index);
  const entry=index.entries.find((e:any)=>url.endsWith('/'+e.path));
  if(!entry)throw Error('Unexpected nonindexed fixture URL');
  if(failures.has(entry.id))throw Error('Synthetic transport unavailable');
  return content(entry.id,url.includes('/'+'1'.repeat(40)+'/')?'1'.repeat(40):'2'.repeat(40));
 };
 return {calls,failures,index,fetcher,content,advance(){revision='2'.repeat(40);},rawCalls(){return calls.filter(u=>!u.startsWith('https://api.github.com/')&&!u.endsWith('/canon_index.yaml'));}};
}
const sessions=(f:ReturnType<typeof fixture>,extra:Record<string,unknown>={})=>new AssessmentReferenceSessions({repository:PUBLIC_REPOSITORY,fetcher:f.fetcher,sectionBytes:128,...extra});
it('delivers exact Unicode/CRLF sources and unchanged labels at one revision; cached file/section modes share bytes',async()=>{
 const f=fixture(),s=sessions(f),old=await s.start();
 const file=await s.files({selection_id:old.selection_id,entry_ids:['second','terminology']});
 const body=JSON.parse(file.text);expect(Buffer.byteLength(file.text)).toBe(file.metadata.file.utf8_bytes);expect(hash(file.text)).toBe(file.metadata.file.received_text_sha256);
 expect(body.selection.revision).toBe('1'.repeat(40));expect(body.sources.map((v:any)=>v.entry.status)).toEqual(['scaffold_for_scientific_review','draft_for_scientific_review']);
 for(const source of body.sources){expect(source.content).toBe(f.content(source.entry.id,'1'.repeat(40)));expect(source.received_text_sha256).toBe(hash(source.content));expect(source.scientific_approval).toBe('not_established');}
 expect(file.metadata.inspection_required).toBe(true);expect(JSON.stringify(file.metadata)).not.toContain('é🌳');
 expect(file.text).not.toContain('canon/hidden.md');expect(body.catalogue.entries.map((e:any)=>e.id)).toEqual(['terminology','second']);expect(body.catalogue.bundles[0].entry_ids).toEqual(['terminology','second']);
 expect(body.catalogue_view_digest.sha256).not.toBe(body.selection.index_received_text_sha256);
 let first=1,full='';while(true){const part=await s.read({selection_id:old.selection_id,entry_id:'terminology',first_section:first,section_count:1});full+=part.sections[0].text;if(part.next_section===null)break;first=part.next_section;}
 expect(full).toBe(body.sources[1].content);expect(f.rawCalls()).toHaveLength(2);
 f.advance();const unchanged=await s.files({selection_id:old.selection_id,entry_ids:['terminology','second']});expect(unchanged.text).toBe(file.text);
 const fresh=await s.start(),newFile=await s.files({selection_id:fresh.selection_id,entry_ids:['terminology']});expect(JSON.parse(newFile.text).sources[0].content).toBe(f.content('terminology','2'.repeat(40)));
 expect(f.calls.filter(u=>u.startsWith('https://api.github.com/'))).toHaveLength(2);
});
it('keeps indexed transport failures explicit and shared across modes without retry/substitution',async()=>{
 const f=fixture();f.failures.add('second');const s=sessions(f),selected=await s.start();
 const input={selection_id:selected.selection_id,entry_ids:['terminology','second']};const file=await s.files(input),body=JSON.parse(file.text);
 expect(body.sources[0].delivery_status).toBe('unavailable');expect(body.sources[0].content).toBeNull();expect(body.sources[0].retrieved_at_utc).toBeNull();expect(body.sources[0].entry.status).toBe('scaffold_for_scientific_review');expect(body.sources[1].delivery_status).toBe('complete');
 f.failures.clear();await s.files(input);await expect(s.read({selection_id:selected.selection_id,entry_id:'second',first_section:1,section_count:1})).rejects.toThrow('Synthetic transport unavailable');expect(f.rawCalls()).toHaveLength(2);
});
it('rejects unknown/hidden/duplicate/unbounded IDs before any source fetch and lost selections without resolving again',async()=>{
 const f=fixture(),s=sessions(f),selected=await s.start();
 for(const ids of [[],['hidden'],['terminology','unknown'],['terminology','terminology'],Array(33).fill('terminology')])await expect(s.files({selection_id:selected.selection_id,entry_ids:ids})).rejects.toThrow('Invalid or unknown');
 expect(f.rawCalls()).toHaveLength(0);const other=sessions(f);await expect(other.files({selection_id:selected.selection_id,entry_ids:['terminology']})).rejects.toThrow('Unknown or lost');expect(f.calls).toHaveLength(2);
});
it('bounds serialized JSON including escaping, rejects it whole, then permits a smaller cached subset',async()=>{
 const f=fixture(Array.from({length:9},(_,i)=>'entry'+i));
 const original=f.fetcher;const fetcher=async(url:string)=>url.endsWith('/canon_index.yaml')||url.startsWith('https://api.github.com/')?original(url):'"'.repeat(260000);
 const s=new AssessmentReferenceSessions({repository:PUBLIC_REPOSITORY,fetcher}),selected=await s.start();
 await expect(s.files({selection_id:selected.selection_id,entry_ids:f.index.entries.map((e:any)=>e.id)})).rejects.toThrow('exceeds file limit');
 const smaller=await s.files({selection_id:selected.selection_id,entry_ids:['entry0']});expect(JSON.parse(smaller.text).sources[0].content).toHaveLength(260000);
});
it('bounds concise metadata even when indexed IDs need JSON escaping',async()=>{
 const ids=Array.from({length:32},(_,i)=>'\u0000'.repeat(180)+i),f=fixture(ids);
 f.index.entries.forEach((e:any,i:number)=>{e.path='canon/safe'+i+'.md';});
 const s=sessions(f),selected=await s.start();await expect(s.files({selection_id:selected.selection_id,entry_ids:ids})).rejects.toThrow('metadata exceeds limit');
});
it('times out without releasing in-flight slots, starting queued reads, or evicting their selection',async()=>{
 const f=fixture(Array.from({length:8},(_,i)=>'entry'+i));let release!:()=>void;const blocked=new Promise<void>(resolve=>{release=resolve;});const raw:string[]=[];const original=f.fetcher;
 const fetcher=async(url:string)=>{if(url.endsWith('/canon_index.yaml')||url.startsWith('https://api.github.com/'))return original(url);raw.push(url);await blocked;return 'valid source';};
 let now=0;const s=new AssessmentReferenceSessions({repository:PUBLIC_REPOSITORY,fetcher,maxSelections:1,idleMs:60000,clock:()=>now,fileDeadlineMs:200});const selected=await s.start();const input={selection_id:selected.selection_id,entry_ids:f.index.entries.map((e:any)=>e.id)};
 const attempts=Promise.allSettled([s.files(input),s.files(input)]);const result=await attempts;
 expect(result.every(r=>r.status==='rejected'&&String(r.reason).includes('timed out'))).toBe(true);expect(raw).toHaveLength(4);
 await expect(s.files(input)).rejects.toThrow('busy');now=61000;await expect(s.start()).rejects.toThrow('capacity');
 release();await new Promise<void>(resolve=>setImmediate(resolve));expect(raw).toHaveLength(4);
 const fresh=await s.start();const file=await s.files({selection_id:fresh.selection_id,entry_ids:['entry0']});expect(JSON.parse(file.text).sources[0].content).toBe('valid source');
});
it('keeps all-unavailable file requests from refreshing idle selections',async()=>{
 const f=fixture();f.failures.add('terminology');let now=0;const s=sessions(f,{maxSelections:1,idleMs:60000,clock:()=>now}),selected=await s.start();now=50000;const empty=await s.files({selection_id:selected.selection_id,entry_ids:['terminology']});expect(JSON.parse(empty.text).sources[0].delivery_status).toBe('unavailable');now=61000;await s.start();await expect(s.files({selection_id:selected.selection_id,entry_ids:['terminology']})).rejects.toThrow('Unknown or lost');
});
it('serves one real MCP resource, rejects mixed/paper arguments before source fetch, and preserves the legacy section default',async()=>{
 const f=fixture(),server=await startAssessmentHttp({fetcher:f.fetcher}),client=new Client({name:'Canon file test',version:'0'});
 try{
  await client.connect(new StreamableHTTPClientTransport(new URL(server.origin+'/mcp')));
  const guidance=client.getInstructions();expect(guidance).toContain('In the default sections mode');expect(guidance).toContain('explicitly selected ChatGPT files prototype');expect(guidance).toContain('SAME assistant turn');
  const start:any=await client.callTool({name:'start_canon_assessment',arguments:{}});const id=JSON.parse(start.content[0].text).selection_id;
  for(const extra of [{delivery_mode:'files',entry_ids:['terminology'],first_section:1},{delivery_mode:'files',entry_ids:['terminology'],entry_id:'terminology'},{delivery_mode:'sections',entry_ids:['terminology'],entry_id:'terminology',first_section:1},{delivery_mode:'files',entry_ids:['terminology'],paper:'NOT_ACCEPTED'},{entry_id:'terminology'}]){
   const wrong:any=await client.callTool({name:'read_canon_sections',arguments:{selection_id:id,...extra}});expect(wrong.isError).toBe(true);expect(wrong.content).toHaveLength(1);
  }
  expect(f.rawCalls()).toHaveLength(0);
  const response:any=await client.callTool({name:'read_canon_sections',arguments:{selection_id:id,delivery_mode:'files',entry_ids:['terminology']}});expect(response.isError).not.toBe(true);expect(response.content).toHaveLength(3);
  const metadata=JSON.parse(response.content[0].text),text=response.content[1].resource.text;const receipt=JSON.parse(response.content[2].resource.text);expect(receipt.schema_version).toBe('wfi.canon-reference-receipt/0.1');expect(receipt.file).toEqual(metadata.file);expect(receipt.selection_id).toBe(id);expect(receipt.requested_entry_ids).toEqual(['terminology']);expect(receipt.inspection_required).toBe(true);expect(response.content[2].resource.uri).toBe(server.origin+'/canon-files/'+id+'/'+hash(text)+'/'+metadata.receipt_file.name);expect(hash(text)).toBe(metadata.file.received_text_sha256);expect(response.content[1].resource.uri).toBe(server.origin+'/canon-files/'+id+'/'+hash(text)+'/'+metadata.file.name);expect(metadata.file.name).toContain(hash(text).slice(0,12));
  const legacy:any=await client.callTool({name:'read_canon_sections',arguments:{selection_id:id,entry_id:'terminology',first_section:1}});expect(legacy.content).toHaveLength(1);expect(JSON.parse(legacy.content[0].text).sections[0].text).toBe(f.content('terminology','1'.repeat(40)));expect(f.rawCalls()).toHaveLength(1);
 }finally{await client.close();await server.close();}
});
it('limits new file-mode upstream reads to four globally across disjoint concurrent bundles',async()=>{
 const f=fixture(Array.from({length:8},(_,i)=>'entry'+i));let active=0,peak=0;const releases:Array<()=>void>=[],raw:string[]=[];const original=f.fetcher;
 const fetcher=async(url:string)=>{if(url.endsWith('/canon_index.yaml')||url.startsWith('https://api.github.com/'))return original(url);raw.push(url);active++;peak=Math.max(peak,active);await new Promise<void>(resolve=>releases.push(resolve));active--;return 'valid source';};
 const s=new AssessmentReferenceSessions({repository:PUBLIC_REPOSITORY,fetcher});const selected=await s.start();
 const first=s.files({selection_id:selected.selection_id,entry_ids:['entry0','entry1','entry2','entry3']});
 const second=s.files({selection_id:selected.selection_id,entry_ids:['entry4','entry5','entry6','entry7']});
 await new Promise<void>(resolve=>setImmediate(resolve));expect(raw).toHaveLength(4);expect(peak).toBe(4);
 releases.splice(0).forEach(release=>release());await new Promise<void>(resolve=>setImmediate(resolve));expect(raw).toHaveLength(8);expect(peak).toBe(4);
 releases.splice(0).forEach(release=>release());await Promise.all([first,second]);expect(active).toBe(0);
});
it('cancels disjoint queued file reads at the deadline without starting them when slots drain',async()=>{
 const f=fixture(Array.from({length:8},(_,i)=>'entry'+i));let release!:()=>void;const blocked=new Promise<void>(resolve=>{release=resolve;});const raw:string[]=[];const original=f.fetcher;
 const fetcher=async(url:string)=>{if(url.endsWith('/canon_index.yaml')||url.startsWith('https://api.github.com/'))return original(url);raw.push(url);await blocked;return 'valid source';};
 const s=new AssessmentReferenceSessions({repository:PUBLIC_REPOSITORY,fetcher,fileDeadlineMs:200});const selected=await s.start();
 const results=await Promise.allSettled([s.files({selection_id:selected.selection_id,entry_ids:['entry0','entry1','entry2','entry3']}),s.files({selection_id:selected.selection_id,entry_ids:['entry4','entry5','entry6','entry7']})]);
 expect(results.every(r=>r.status==='rejected'&&String(r.reason).includes('timed out'))).toBe(true);expect(raw).toHaveLength(4);
 release();await new Promise<void>(resolve=>setImmediate(resolve));expect(raw).toHaveLength(4);
 const next=await s.files({selection_id:selected.selection_id,entry_ids:['entry4']});expect(JSON.parse(next.text).sources[0].delivery_status).toBe('complete');expect(raw).toHaveLength(5);
});
