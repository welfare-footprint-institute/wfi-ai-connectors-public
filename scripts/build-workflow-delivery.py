#!/usr/bin/env python3
"""Bake exact public archives for every retained pin; never assemble ZIPs from text."""
import argparse, base64, hashlib, importlib.util, json, tempfile, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('published_delivery',ROOT/'scripts/verify-published-releases.py')
published=importlib.util.module_from_spec(spec);spec.loader.exec_module(published)

def build(output, cache=None):
    pins=ROOT/'src/workflow-pins.json'; pin_data=json.loads(pins.read_text())
    tags=sorted({p['release'].rsplit('/',1)[1] for releases in pin_data['workflows'].values() for p in releases})
    publications={};archives=[]
    with tempfile.TemporaryDirectory() as tmp:
        for tag in tags:
            manifest=ROOT/'releases'/f'{tag}.json';raw=manifest.read_bytes()
            assets=Path(cache)/tag if cache else Path(tmp)/tag
            if cache and assets.exists(): published.checker.verify(manifest,pins,assets)
            else:
                for attempt in range(3):
                    try:
                        published.verify_published(manifest,pins,assets)
                        break
                    except ValueError as error:
                        if attempt==2 or not str(error).startswith(('Published pilot asset unavailable:', 'Tagged verification source unavailable')):raise
                        time.sleep(1)

            publications[tag]=raw.decode()
            for w in json.loads(raw)['workflows']:
                archives.append({'workflow_id':w['id'],'package_version':w['package_version'],
                                 'archive_base64':base64.b64encode((assets/w['archive_name']).read_bytes()).decode()})
    expected={(i,p['package_version']) for i,releases in pin_data['workflows'].items() for p in releases}
    actual=[(a['workflow_id'],a['package_version']) for a in archives]
    if len(actual)!=len(expected) or set(actual)!=expected:raise ValueError('Retained delivery inventory differs')
    payload=(json.dumps({'schema_version':'wfi.workflow-file-delivery/0.1','publications':publications,'archives':archives},separators=(',',':'))+'\n').encode()
    if len(payload)>16*1024*1024:raise ValueError('Delivery payload too large')
    output=Path(output);output.parent.mkdir(parents=True,exist_ok=True)
    with output.open('xb') as f:f.write(payload)
    return {'archives':len(archives),'publications':len(publications),'bytes':len(payload)}
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path,required=True);p.add_argument('--assets-cache',type=Path)
    a=p.parse_args();print(json.dumps(build(a.output,a.assets_cache)))
