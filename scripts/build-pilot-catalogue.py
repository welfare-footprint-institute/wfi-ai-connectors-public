#!/usr/bin/env python3
"""Bake the reviewed public release into the image; no operator catalogue variable."""
import argparse
import importlib.util
import json
from pathlib import Path
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('published', HERE/'verify-published-releases.py')
published = importlib.util.module_from_spec(spec)
spec.loader.exec_module(published)


def build(manifest, pins, output, active_versions=None):
    output = Path(output)
    if output.exists() or output.is_symlink():
        raise ValueError('Use a new baked catalogue path')
    manifests = [manifest] if isinstance(manifest,(str,Path)) else list(manifest)
    if not manifests or len(manifests)>32:
        raise ValueError('Provide bounded active publication manifests')
    selected = None if active_versions is None else json.loads(Path(active_versions).read_text())
    if selected is not None and (not isinstance(selected,dict) or set(selected) != set(json.loads(Path(pins).read_text())['workflows']) or
                                 not all(isinstance(v,str) and v and len(v)<=150 for v in selected.values())):
        raise ValueError('Invalid explicit active package versions')
    with tempfile.TemporaryDirectory() as temp:
        # Fetches every ZIP/skill alias, full tagged publication and checksums;
        # verifies complete membership/bytes against the committed manifest/pins.
        workflows = []
        seen = set()
        for index,manifest in enumerate(manifests):
            assets = Path(temp)/str(index)
            published.verify_published(manifest, pins, assets)
            for w in json.loads(Path(manifest).read_text())['workflows']:
                if selected is not None and selected.get(w['id']) != w['package_version']:continue
                if w['id'] in seen:raise ValueError('Duplicate active workflow across publications')
                seen.add(w['id'])
                item = {k:w[k] for k in ('id','name','description','package_id','package_version','archive_sha256')}
                with zipfile.ZipFile(assets/w['archive_name']) as z:
                    item['files'] = {name:{**identity,'text':z.read(w['package_id']+'/'+name).decode('utf-8')}
                                     for name,identity in w['files'].items()}
                workflows.append(item)
        if seen != set(json.loads(Path(pins).read_text())['workflows']):
            raise ValueError('Active publications do not cover the complete pinned tool inventory')
        if selected is not None:
            workflows.sort(key=lambda item: list(selected).index(item['id']))
        data = (json.dumps({'schema_version':'wfi.workflow-catalogue/0.1','workflows':workflows},
                           ensure_ascii=False,sort_keys=True)+'\n').encode()
        if len(data)>6*1024*1024:
            raise ValueError('Baked catalogue too large')
        output.parent.mkdir(parents=True,exist_ok=True)
        with output.open('xb') as f:
            f.write(data)
    return {'workflow_count':len(workflows),'bytes':len(data),'scientific_approval':False}


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--manifest',type=Path,required=True,action='append')
    p.add_argument('--pins',type=Path,default=Path('src/workflow-pins.json'))
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--active-versions',type=Path)
    a=p.parse_args()
    print(json.dumps(build(a.manifest,a.pins,a.output,a.active_versions)))
