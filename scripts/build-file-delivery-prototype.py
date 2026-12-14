#!/usr/bin/env python3
"""Generate prototype bytes from the existing reviewed public release, never edit copies."""
import argparse
import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import zipfile

ROOT=Path(__file__).resolve().parents[1]
TAG='workflow-pilot-2026-12-10.2'
PUBLICATION_SHA256='6b184b172f3ab99cbd7dd4228fabae2680e360bb48e2e864078914749721bcd5'
spec=importlib.util.spec_from_file_location('release_check',ROOT/'scripts/verify-pilot-release.py')
checker=importlib.util.module_from_spec(spec);spec.loader.exec_module(checker)

def build(assets,output):
    assets,output=Path(assets),Path(output)
    manifest_path=ROOT/'releases'/f'{TAG}.json'
    checker.verify(manifest_path,ROOT/'src/workflow-pins.json',assets)
    publication=(assets/'workflow-release-manifest.json').read_bytes()
    if hashlib.sha256(publication).hexdigest()!=PUBLICATION_SHA256 or publication!=manifest_path.read_bytes():
        raise ValueError('Original tagged publication differs')
    manifest=json.loads(publication)
    if len(manifest['workflows'])!=1 or manifest['workflows'][0]['id']!='neurophilosopher':
        raise ValueError('Prototype supports only the reviewed Neurophilosopher release')
    w=manifest['workflows'][0]
    raw=(assets/w['archive_name']).read_bytes()
    workflow={k:w[k] for k in ('id','name','description','package_id','package_version','archive_sha256')}
    files={}
    with zipfile.ZipFile(assets/w['archive_name']) as z:
        for name in z.namelist():
            data=z.read(name);filename=name.removeprefix(w['package_id']+'/')
            files[filename]={'text':data.decode('utf-8'),'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)}
    workflow['files']=files
    result={'schema_version':'wfi.connector-delivery-prototype/0.1','workflow':workflow,
        'archive_base64':base64.b64encode(raw).decode('ascii'),
        'publication_text':publication.decode('utf-8'),'publication_sha256':PUBLICATION_SHA256}
    output.parent.mkdir(parents=True,exist_ok=True)
    with output.open('x') as f:f.write(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    return {'package':w['package_version'],'files':len(files),'archive_bytes':len(raw),'scientific_approval':False}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--assets',type=Path,required=True);p.add_argument('--output',type=Path,required=True)
    a=p.parse_args();print(json.dumps(build(a.assets,a.output)))
