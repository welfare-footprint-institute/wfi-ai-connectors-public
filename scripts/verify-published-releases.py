#!/usr/bin/env python3
"""Read exact public release assets and compare them with reviewed fingerprints. No deploy."""
import argparse
import importlib.util
import json
from pathlib import Path
import tempfile
import shutil
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('release_check', HERE/'verify-pilot-release.py')
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)


def verify_published(manifest_path, pins_path, assets_out=None):
    manifest_path = Path(manifest_path)
    checker.verify(manifest_path, pins_path)
    manifest = json.loads(manifest_path.read_text())
    base = manifest['manifest_url'].removesuffix('workflow-release-manifest.json')
    names = ['workflow-release-manifest.json', 'SHA256SUMS']
    for w in manifest['workflows']:
        names += [w['archive_name'], w['package_id']+'.skill']
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        for name in names:
            try:
                with urlopen(base+name, timeout=30) as response:
                    data = response.read(500001)
            except Exception:
                # Do not echo redirect URLs, query strings, tokens or response content.
                raise ValueError('Published pilot asset unavailable: '+name) from None
            if len(data) > 500000:
                raise ValueError('Oversized public release asset')
            (folder/name).write_bytes(data)
        if manifest.get('verification_url'):
            try:
                with urlopen(manifest['verification_url'], timeout=30) as response:
                    verification_bytes = response.read(500001)
            except Exception:
                raise ValueError('Tagged verification source unavailable') from None
            if verification_bytes != manifest_path.read_bytes():
                raise ValueError('Tagged verification source differs from release manifest')
        result = checker.verify(manifest_path, pins_path, folder)
        result['publication_verified'] = True
        result['tagged_verification_source_checked'] = bool(manifest.get('verification_url'))
        if assets_out is not None:
            target = Path(assets_out)
            if target.exists() or target.is_symlink():
                raise ValueError('Use a new verified asset directory')
            shutil.copytree(folder, target)
        return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', required=True, action='append', type=Path)
    parser.add_argument('--pins', default='src/workflow-pins.json', type=Path)
    args = parser.parse_args()
    print(json.dumps([verify_published(p, args.pins) for p in args.manifest], indent=2))
