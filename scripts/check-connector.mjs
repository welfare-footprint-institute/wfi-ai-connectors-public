#!/usr/bin/env node
// Explicit/manual probe: no scheduler, alert destination, secrets or production mutation.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {checkConnector} from '../dist/connector-readiness.js';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2), opts={active:[],retained:[]};
  for(let i=0;i<args.length;i++) {
    if(args[i]==='--origin') opts.origin=args[++i];
    else if(args[i]==='--active') opts.active.push(JSON.parse(await readFile(args[++i],'utf8')));
    else if(args[i]==='--retained') opts.retained.push(JSON.parse(await readFile(args[++i],'utf8')));
    else if(args[i]==='--expected-version') opts.expectedVersion=args[++i];
    else throw new Error('Unknown probe option');
  }
  if(!opts.origin||!opts.active.length) throw new Error('Usage: check-connector.mjs --origin HTTPS_ORIGIN --active MANIFEST [--active MANIFEST] [--retained MANIFEST] [--expected-version VERSION]');
  try {
    const report=await checkConnector(opts);
    console.log(JSON.stringify(report,null,2));
    if(!report.ok) process.exitCode=1;
  } catch {
    // No upstream response text, URL credentials, arguments or paper data in output.
    console.error('Connector readiness check failed; no assessment or source selection was started.');
    process.exitCode=1;
  }
}
