/** Read-only deployment probe. Never starts an assessment or fetches/runs workflow code. */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { httpFetchText } from './fetch-canon.js';

export interface ReadinessWorkflow {
  id: string; package_id: string; package_version: string; archive_sha256: string;
  files: Record<string, {sha256: string}>;
}
export interface ReadinessManifest { release_url: string; workflows: ReadinessWorkflow[] }

export async function checkConnector(opts: {
  origin: string; active: ReadinessManifest | ReadinessManifest[]; retained?: ReadinessManifest[];
  expectedVersion?: string;
}) {
  const url = new URL(opts.origin);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('Use an exact HTTPS origin or loopback, without credentials or query');
  }
  const active = Array.isArray(opts.active) ? opts.active : [opts.active];
  const ids = active.flatMap(m => m.workflows.map(w => w.id));
  if (!ids.length || ids.length > 32 || new Set(ids).size !== ids.length ||
      ids.some(id => !/^[a-z][a-z0-9-]{0,79}$/.test(id))) throw new Error('Invalid expected workflow inventory');
  const checks: Array<{check: string; passed: boolean}> = [];
  const check = (name: string, passed: boolean) => { checks.push({check: name, passed}); };
  const health = JSON.parse(await httpFetchText(url.origin + '/healthz', {timeoutMs: 15000, maxBytes: 10000}));
  check('healthy public pinned pilot', health.status === 'ok' && health.stage === 'pilot' && health.workflows_pinned === true &&
    health.token_required === false && health.paper_uploads === false && health.scientific_approval === false);
  if (opts.expectedVersion) check('expected deployed version', health.version === opts.expectedVersion);
  const client = new Client({name: 'wfi-readonly-deployment-check', version: '0.1.0'});
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', url)));
    const tools = (await client.listTools()).tools.map(t => t.name).sort();
    check('five expected tools', JSON.stringify(tools) === JSON.stringify([
      'list_wfi_workflows', 'read_canon_sections', 'read_wfi_workflow_file', 'start_canon_assessment', 'start_wfi_workflow'].sort()));
    const call = async (args: Record<string, string>) => {
      const result = await client.callTool({name: 'list_wfi_workflows', arguments: args}, undefined, {timeout: 15000});
      const content = result.content;
      if (result.isError || !Array.isArray(content) || content[0]?.type !== 'text' ||
          typeof content[0].text !== 'string') throw new Error('Workflow descriptor lookup failed');
      return JSON.parse(content[0].text);
    };
    const menu = await call({});
    check('complete workflow menu', Array.isArray(menu.workflows) &&
      JSON.stringify(menu.workflows.map((w: {id: string}) => w.id).sort()) === JSON.stringify([...ids].sort()));
    for (const manifest of active) for (const w of manifest.workflows) {
      const item = menu.workflows?.find((x: {id: string}) => x.id === w.id);
      check('active identity:' + w.id, item?.package_version === w.package_version && item?.package_id === w.package_id &&
        item?.archive_sha256 === w.archive_sha256 && item?.release === manifest.release_url);
    }
    let checkerCount = 0;
    const seen = new Set<string>();
    for (const manifest of [...active, ...(opts.retained ?? [])]) {
      for (const w of manifest.workflows) {
        const key = w.id + ':' + w.package_version;
        if (seen.has(key)) continue;
        seen.add(key);
        const result = await call({workflow_id: w.id, package_version: w.package_version});
        const download = result.package_download;
        check('exact checker:' + key, result.workflow_id === w.id && result.scientific_approval === false &&
          download?.package_version === w.package_version && download?.package_id === w.package_id &&
          download?.sha256 === w.archive_sha256 && download?.release_url === manifest.release_url &&
          download?.url === manifest.release_url.replace('/tag/', '/download/') + '/' + w.package_id + '.zip');
        check('complete file pins:' + key, result.file_pins &&
          JSON.stringify(Object.keys(result.file_pins).sort()) === JSON.stringify(Object.keys(w.files).sort()) &&
          Object.entries(w.files).every(([name, file]) => result.file_pins[name]?.pinned_sha256 === file.sha256 &&
            result.file_pins[name]?.release === manifest.release_url));
        check('early loading gate:' + key,
          download?.verification_gate?.schema_version === 'wfi.client-loading-gate/0.1' &&
          download?.verification_gate?.checks_before_any_package_write?.length >= 4);
        checkerCount++;
      }
    }
    return {checked_at_utc: new Date().toISOString(), origin: url.origin, version: health.version,
      ok: checks.every(c => c.passed), workflow_count: ids.length, checker_count: checkerCount, checks,
      scope: 'Health, discovery and exact-version metadata only. No Canon selection, paper, package execution or scientific/native acceptance.'};
  } finally { await client.close(); }
}
