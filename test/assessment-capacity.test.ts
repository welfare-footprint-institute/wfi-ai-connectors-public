import { expect, it } from 'vitest';
import { AssessmentReferenceSessions } from '../src/assessment-mcp.js';
import { PUBLIC_REPOSITORY } from '../src/assessment-http.js';
import { baseIndexObject } from './fixtures.js';

const revision = '1'.repeat(40);
function fixture() {
  let commits = 0, rejectCommit = false, rejectSource = false;
  let release: () => void = () => {};
  let wait: Promise<void> = Promise.resolve();
  return {
    calls: () => commits,
    block() { wait = new Promise<void>(resolve => { release = resolve; }); },
    release() { release(); },
    failCommit(value: boolean) { rejectCommit = value; },
    failSource(value: boolean) { rejectSource = value; },
    async fetcher(url: string) {
      if (url.startsWith('https://api.github.com/')) {
        commits++; await wait;
        if (rejectCommit) throw new Error('Synthetic upstream unavailable');
        return JSON.stringify({sha: revision});
      }
      if (url.endsWith('/canon_index.yaml')) return JSON.stringify(baseIndexObject());
      if (rejectSource) throw new Error('Synthetic source unavailable');
      return 'Invented terminology.\n';
    },
  };
}
const read = (selection_id: string, first_section = 1) => ({selection_id, entry_id: 'terminology', first_section, section_count: 1});

it('reserves admission before fetching so a burst cannot amplify upstream requests beyond capacity', async () => {
  const f = fixture(); f.block();
  const sessions = new AssessmentReferenceSessions({repository: PUBLIC_REPOSITORY, fetcher: f.fetcher, maxSelections: 4});
  const settled = Promise.allSettled(Array.from({length: 64}, () => sessions.start()));
  await Promise.resolve();
  // Release even if the assertion fails, leaving no stranded test promises.
  const calls = f.calls(); f.release();
  const results = await settled;
  expect(calls).toBe(4);
  const accepted = results.filter(r => r.status === 'fulfilled');
  expect(accepted).toHaveLength(4);
  expect(results.filter(r => r.status === 'rejected')).toHaveLength(60);
  for (const result of accepted) {
    if (result.status === 'fulfilled') expect((await sessions.read(read(result.value.selection_id))).selection_id).toBe(result.value.selection_id);
  }
  await expect(sessions.start()).rejects.toThrow('Selection capacity reached');
});

it('releases failed start reservations so upstream errors do not permanently occupy capacity', async () => {
  const f = fixture(); f.failCommit(true);
  const sessions = new AssessmentReferenceSessions({repository: PUBLIC_REPOSITORY, fetcher: f.fetcher, maxSelections: 1});
  await expect(sessions.start()).rejects.toThrow('Synthetic upstream unavailable');
  f.failCommit(false);
  const selected = await sessions.start();
  expect((await sessions.read(read(selected.selection_id))).selection_id).toBe(selected.selection_id);
});

it('out-of-range reads cannot keep abandoned selections alive', async () => {
  let clock = 0;
  const f = fixture();
  const sessions = new AssessmentReferenceSessions({repository: PUBLIC_REPOSITORY, fetcher: f.fetcher, maxSelections: 1,
    idleMs: 60000, clock: () => clock});
  const original = await sessions.start();
  clock = 50000;
  await expect(sessions.read(read(original.selection_id, 999))).rejects.toThrow('Missing section');
  clock = 60000;
  const fresh = await sessions.start();
  expect(fresh.selection_id).not.toBe(original.selection_id);
  await expect(sessions.read(read(original.selection_id))).rejects.toThrow('Unknown or lost selection');
});

it('failed source retrieval cannot keep abandoned selections alive or silently retry within one selection', async () => {
  let clock = 0;
  const f = fixture();
  const sessions = new AssessmentReferenceSessions({repository: PUBLIC_REPOSITORY, fetcher: f.fetcher, maxSelections: 1,
    idleMs: 60000, clock: () => clock});
  const original = await sessions.start();
  clock = 50000; f.failSource(true);
  await expect(sessions.read(read(original.selection_id))).rejects.toThrow('Synthetic source unavailable');
  f.failSource(false);
  await expect(sessions.read(read(original.selection_id))).rejects.toThrow('Synthetic source unavailable');
  clock = 60000;
  const fresh = await sessions.start();
  expect((await sessions.read(read(fresh.selection_id))).selection_id).toBe(fresh.selection_id);
});

it.each(['valid', 'failed', 'out-of-range'] as const)('protects an in-flight %s read until completion without extending failed reads', async outcome => {
  let clock = 0;
  let unblock!: () => void, began!: () => void;
  const pending = new Promise<void>(resolve => { unblock = resolve; });
  const started = new Promise<void>(resolve => { began = resolve; });
  const sessions = new AssessmentReferenceSessions({repository: PUBLIC_REPOSITORY, maxSelections: 1,
    idleMs: 60000, sectionBytes: 128, clock: () => clock, fetcher: async url => {
      if (url.startsWith('https://api.github.com/')) return JSON.stringify({sha: revision});
      if (url.endsWith('/canon_index.yaml')) return JSON.stringify(baseIndexObject());
      began(); await pending;
      if (outcome === 'failed') throw new Error('Synthetic source unavailable');
      return 'Invented reference text. '.repeat(20);
    }});
  const original = await sessions.start();
  clock = 59000;
  // Observe rejection immediately, even when the pending fetch later fails.
  const reading = sessions.read(read(original.selection_id, outcome === 'out-of-range' ? 999 : 1))
    .then(value => ({value, error: null}), error => ({value: null, error}));
  await started; clock = 60000;
  try { await expect(sessions.start()).rejects.toThrow('Selection capacity reached'); }
  finally { unblock(); }
  const result = await reading;
  if (outcome === 'valid') {
    expect(result.error).toBeNull();
    expect(result.value!.next_read).not.toBeNull();
    expect((await sessions.read(result.value!.next_read!.arguments)).selection_id).toBe(original.selection_id);
    clock = 119999;
    await expect(sessions.start()).rejects.toThrow('Selection capacity reached');
    clock = 120000;
  } else {
    expect(result.error?.message).toContain(outcome === 'failed' ? 'Synthetic source unavailable' : 'Missing section');
  }
  const fresh = await sessions.start();
  expect(fresh.selection_id).not.toBe(original.selection_id);
  await expect(sessions.read(read(original.selection_id))).rejects.toThrow('Unknown or lost selection');
});
