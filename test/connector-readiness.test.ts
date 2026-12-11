import {createHash} from 'node:crypto';
import {expect, it} from 'vitest';
import {checkConnector} from '../src/connector-readiness.js';
import {startAssessmentHttp, HTTP_VERSION} from '../src/assessment-http.js';
import {WorkflowCatalogue} from '../src/workflow-mcp.js';
import {pinsFromCatalogue} from '../src/workflow-pins.js';
import {AuditLog} from '../src/audit-log.js';

function fixture() {
  const text='Invented readiness fixture.\n';
  const sha256=createHash('sha256').update(text).digest('hex');
  const workflow={id:'invented',name:'Invented fixture',description:'Synthetic only',package_id:'wfi-invented',
    package_version:'0.1-pilot.1',archive_sha256:'1'.repeat(64),files:{'SKILL.md':{text,bytes:Buffer.byteLength(text),sha256}}};
  const release_url='https://github.com/welfare-footprint-institute/wfi-ai-connectors-public/releases/tag/workflow-pilot-2026-12-07.3';
  const pins=pinsFromCatalogue([workflow],{invented:release_url});
  return {workflow,active:{release_url,workflows:[workflow]},catalogue:new WorkflowCatalogue({schema_version:'wfi.workflow-catalogue/0.1',workflows:[workflow]},{pins})};
}

it('probes real HTTP discovery and recovery metadata without ever selecting Canon',async()=>{
  const f=fixture();let fetches=0;
  const server=await startAssessmentHttp({workflows:f.catalogue,audit:new AuditLog(()=>{}),
    fetcher:async()=>{fetches++;throw new Error('Must not fetch Canon');}});
  try {
    const report=await checkConnector({origin:server.origin,active:f.active,retained:[f.active],expectedVersion:HTTP_VERSION});
    expect(report.ok).toBe(true);expect(report.workflow_count).toBe(1);expect(report.checker_count).toBe(1);
    expect(fetches).toBe(0);
    const wrong=structuredClone(f.active);wrong.workflows[0].archive_sha256='2'.repeat(64);
    const mismatch=await checkConnector({origin:server.origin,active:wrong,expectedVersion:'unexpected'});
    expect(mismatch.ok).toBe(false);expect(mismatch.checks.filter(c=>!c.passed).map(c=>c.check)).toContain('active identity:invented');
    expect(fetches).toBe(0);
  } finally {await server.close();}
});

it('rejects unsafe probe origins and duplicate expected workflow IDs before accessing a server',async()=>{
  const f=fixture();
  for(const origin of ['http://example.com','https://user:password@example.com','https://example.com/?token=secret']) {
    await expect(checkConnector({origin,active:f.active})).rejects.toThrow('exact HTTPS origin');
  }
  await expect(checkConnector({origin:'https://example.com',active:{...f.active,workflows:[f.workflow,f.workflow]}})).rejects.toThrow('Invalid expected workflow inventory');
});

it('checks added workflows against their own publication without changing existing identities',async()=>{
  const f=fixture();
  const second={...f.workflow,id:'second',name:'Second fixture',package_id:'wfi-second'};
  const release_url=f.active.release_url.replace('2026-12-07.3','2026-12-10.1');
  const pins=pinsFromCatalogue([f.workflow,second],{invented:f.active.release_url,second:release_url});
  const catalogue=new WorkflowCatalogue({schema_version:'wfi.workflow-catalogue/0.1',workflows:[f.workflow,second]},{pins});
  let fetches=0;
  const server=await startAssessmentHttp({workflows:catalogue,audit:new AuditLog(()=>{}),
    fetcher:async()=>{fetches++;throw new Error('Must not fetch Canon');}});
  try {
    const active=[f.active,{release_url,workflows:[second]}];
    const result=await checkConnector({origin:server.origin,active,retained:[f.active]});
    expect(result.ok).toBe(true);expect(result.workflow_count).toBe(2);expect(result.checker_count).toBe(2);
    await expect(checkConnector({origin:server.origin,active:[...active,f.active]})).rejects.toThrow('Invalid expected workflow inventory');
    expect(fetches).toBe(0);
  } finally {await server.close();}
});
