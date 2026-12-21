import {expect, it} from 'vitest';
import {AssessmentReferenceSessions} from '../src/assessment-mcp.js';
import {PUBLIC_REPOSITORY} from '../src/assessment-http.js';
import {baseIndexObject} from './fixtures.js';

function setup() {
  const state = {revision:'1'.repeat(40), clock:0, commits:0, indexes:0, bodies:0,
    index:baseIndexObject(), fail:false, body:'x'.repeat(180), wait:Promise.resolve()};
  const sessions = new AssessmentReferenceSessions({repository:PUBLIC_REPOSITORY, sectionBytes:128,
    idleMs:60000, clock:()=>state.clock, fetcher:async url=>{
      if(url.startsWith('https://api.github.com/')) {
        state.commits++; return JSON.stringify({sha:state.revision});
      }
      if(url.endsWith('/canon_index.yaml')) {state.indexes++;return JSON.stringify(state.index);}
      state.bodies++; await state.wait;
      if(state.fail) throw new Error('test source unavailable');
      return state.body;
    }});
  const read=(id:string,entry='terminology',first=1)=>sessions.read({
    selection_id:id,entry_id:entry,first_section:first,section_count:1});
  return {state,read,start:()=>sessions.start()};
}

it('keeps 128 distinct selections and counts one large source once, without caching main',async()=>{
  const {state,start,read}=setup();
  state.body='x'.repeat(400000);
  const ids=new Set<string>();
  for(let i=0;i<128;i++) {
    const s=await start();
    ids.add(s.selection_id);
    const page=await read(s.selection_id);
    expect(page.selection_id).toBe(s.selection_id);
    expect(page.selection.selected_at_utc).toBe(s.selected_at_utc);
    expect(page.next_read?.arguments.selection_id).toBe(s.selection_id);
    expect(page.total_sections).toBe(3125);
  }
  expect(ids.size).toBe(128);
  await expect(start()).rejects.toThrow('Selection capacity');
  expect([state.commits,state.indexes,state.bodies]).toEqual([128,128,1]);
});

it('does not share inspection state, consumer mutations or failed range claims',async()=>{
  const {state,start,read}=setup();
  state.index.entries.push({...state.index.entries[0],id:'deprecated_terms',path:'glossary/deprecated_terms.md'});
  const a=await start(), b=await start();
  const first=await read(a.selection_id);
  first.entry.title='mutated';
  first.selection.repository.branch='wrong';
  first.sections[0].text='wrong';
  await expect(read(b.selection_id,'terminology',99)).rejects.toThrow('Missing section');
  const unrelated=await read(b.selection_id,'deprecated_terms');
  expect(unrelated.prepared_source_sections).toEqual({deprecated_terms:2});
  const next=await read(b.selection_id);
  expect(next.prepared_source_sections).toEqual({deprecated_terms:2,terminology:2});
  expect(next.entry.title).not.toBe('mutated');
  expect(next.sections[0].text).toBe('x'.repeat(128));
  expect(next.selection.repository.branch).toBe('main');
  expect(next.entry.status).toBe('draft_for_scientific_review');
  expect(next.scientific_approval).toBe('not_established');
  expect((await read(a.selection_id)).prepared_source_sections).toEqual({terminology:2});
  expect(state.bodies).toBe(2);
});

it('shares an in-flight fetch but does not poison later selections or retry within failed ones',async()=>{
  const {state,start,read}=setup();
  const a=await start(),b=await start();
  let unblock!:()=>void;
  state.wait=new Promise(resolve=>{unblock=resolve});
  state.fail=true;
  const responses=Promise.allSettled([read(a.selection_id),read(b.selection_id)]);
  unblock();
  expect((await responses).map(r=>r.status)).toEqual(['rejected','rejected']);
  expect(state.bodies).toBe(1);
  state.fail=false;
  await read((await start()).selection_id);
  await expect(read(a.selection_id)).rejects.toThrow('test source unavailable');
  await expect(read(b.selection_id)).rejects.toThrow('test source unavailable');
  expect(state.bodies).toBe(2);
});

it('rejects index drift at one revision and isolates changed publications and labels',async()=>{
  const {state,start,read}=setup();
  const a=await start();
  await read(a.selection_id);
  state.index.entries[0].status='scaffold_for_scientific_review';
  await expect(start()).rejects.toThrow('Published index changed');
  state.revision='2'.repeat(40);state.body='new';
  const b=await start();
  const current=await read(b.selection_id),old=await read(a.selection_id);
  expect(current.revision).toBe(state.revision);
  expect(current.entry.status).toBe('scaffold_for_scientific_review');
  expect(current.sections[0].text).toBe('new');
  expect(old.revision).toBe(a.revision);
  expect(old.entry.status).toBe('draft_for_scientific_review');
  expect(old.sections[0].text).toBe('x'.repeat(128));
  expect(state.bodies).toBe(2);
});

it('keeps a shared snapshot until the final selection expires and releases its bytes',async()=>{
  const {state,start,read}=setup();
  const a=await start();await read(a.selection_id);
  state.clock=45000;
  const b=await start();
  state.clock=60000;
  await expect(read(a.selection_id)).rejects.toThrow('lost selection');
  await read(b.selection_id);expect(state.bodies).toBe(1);
  state.clock=120000;
  const c=await start();
  await expect(read(b.selection_id)).rejects.toThrow('lost selection');
  await read(c.selection_id);expect(state.bodies).toBe(2);
});

it('bounds expensive concurrent starts and distinct snapshots separately from handles',async()=>{
  const {state,start}=setup();
  const burst=await Promise.allSettled(Array.from({length:64},start));
  expect(burst.filter(r=>r.status==='fulfilled')).toHaveLength(32);
  expect(state.commits).toBe(32);
  for(let i=2;i<=32;i++) {state.revision=i.toString(16).padStart(40,'0');await start();}
  state.revision='3'.repeat(40);
  await expect(start()).rejects.toThrow('snapshot capacity');
  state.revision='1'.repeat(40);
  expect((await start()).revision).toBe(state.revision);
  state.clock=60000;
  state.revision='3'.repeat(40);
  expect((await start()).revision).toBe(state.revision);
});

it('bounds all distinct source bytes and returns capacity after the last user expires',async()=>{
  const {state,start,read}=setup();
  for(let i=0;i<34;i++)state.index.entries.push({...state.index.entries[0],id:'extra_'+i,path:'extra_'+i+'.md'});
  state.body='x'.repeat(500000);
  const a=await start();
  for(let i=0;i<33;i++)await read(a.selection_id,'extra_'+i);
  await expect(read(a.selection_id,'extra_33')).rejects.toThrow('content capacity');
  state.clock=60000;
  const b=await start();
  expect((await read(b.selection_id,'extra_33')).received_utf8_bytes).toBe(500000);
});
