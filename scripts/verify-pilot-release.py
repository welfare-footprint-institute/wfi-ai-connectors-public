#!/usr/bin/env python3
"""Check release metadata/pins and optionally exact staged/downloaded public ZIPs. No network."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import zipfile


def require(value, message):
    if not value:
        raise ValueError(message)


def verify(manifest_path, pins_path, assets=None):
    manifest_path, pins_path = Path(manifest_path), Path(pins_path)
    manifest_bytes = manifest_path.read_bytes()
    manifest, pins = json.loads(manifest_bytes), json.loads(pins_path.read_text())
    require(manifest['schema_version'] == 'wfi.workflow-release/0.1' and
            manifest['scientific_approval'] is False, 'invalid release manifest')
    tag_url = manifest['release_url']
    require(re.fullmatch(r'https://github.com/welfare-footprint-institute/[a-z0-9-]+/releases/tag/[A-Za-z0-9._-]+', tag_url),
            'use an exact WFI tagged release URL')
    require(tag_url.endswith('/' + manifest['release_tag']) and
            manifest['manifest_url'] == tag_url.replace('/tag/', '/download/') + '/workflow-release-manifest.json',
            'release URL mismatch')
    if 'verification_url' in manifest:
        repository = tag_url.split('/')[4]
        expected_verification = ('https://raw.githubusercontent.com/welfare-footprint-institute/' + repository + '/' +
                                 manifest['release_tag'] + '/releases/' + manifest['release_tag'] + '.json')
        require(manifest['verification_url'] == expected_verification, 'verification URL must use the exact same public release tag')
    require(pins['schema_version'] == 'wfi.workflow-pins/0.1', 'invalid pins schema')
    workflows = manifest['workflows']
    require(1 <= len(workflows) <= 32 and len({w['id'] for w in workflows}) == len(workflows), 'invalid workflow inventory')
    # A retained publication may predate a newly added tool. Every published
    # workflow must still have its exact reviewed pin; active image completeness
    # is enforced over the union of active publications by the catalogue builder.
    require({w['id'] for w in workflows} <= set(pins['workflows']), 'pin inventory mismatch')
    expected_assets = {'workflow-release-manifest.json', 'SHA256SUMS'}
    for w in workflows:
        require(re.fullmatch(r'wfi-[a-z0-9-]+', w['package_id']), 'unsafe package name')
        matching = [p for p in pins['workflows'][w['id']] if p['package_version'] == w['package_version']]
        require(len(matching) == 1, 'release version missing or duplicated in pins')
        pin = matching[0]
        require(all(pin[k] == w[k] for k in ('name', 'description', 'package_id', 'package_version', 'archive_sha256')) and
                pin['release'] == tag_url and pin['files'] == {n: b['sha256'] for n, b in w['files'].items()},
                'release metadata differs from committed pins')
        require(w['archive_name'] == w['package_id'] + '.zip', 'unsafe archive name')
        require(1 <= len(w['files']) <= 32, 'invalid file count')
        for n, binding in w['files'].items():
            require(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]*(?:/[A-Za-z0-9][A-Za-z0-9_.-]*)*', n) and
                    all(p not in {'.', '..'} for p in n.split('/')), 'unsafe member name')
            require(set(binding) == {'bytes', 'sha256'} and type(binding['bytes']) is int and 0 < binding['bytes'] <= 500000 and
                    re.fullmatch(r'[a-f0-9]{64}', binding['sha256']), 'invalid file fingerprint')
        expected_assets.update({w['archive_name'], w['package_id'] + '.skill'})
        if assets is None:
            continue
        root = Path(assets)
        path = root / w['archive_name']
        require(path.is_file() and not path.is_symlink() and path.stat().st_size <= 500000, 'missing/linked/oversized ZIP')
        raw = path.read_bytes()
        require(len(raw) == w['archive_bytes'] and hashlib.sha256(raw).hexdigest() == w['archive_sha256'], 'archive identity differs')
        alias = root / (w['package_id'] + '.skill')
        require(alias.is_file() and not alias.is_symlink() and alias.read_bytes() == raw, 'skill alias differs')
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            names = [w['package_id'] + '/' + n for n in w['files']]
            require(set(z.namelist()) == set(names) and len(z.namelist()) == len(names), 'archive membership differs')
            require(not any(stat.S_ISLNK(i.external_attr >> 16) for i in z.infolist()) and
                    sum(i.file_size for i in z.infolist()) <= 1000000, 'linked or oversized archive content')
            for n, identity in w['files'].items():
                raw_file = z.read(w['package_id'] + '/' + n)
                require(len(raw_file) == identity['bytes'] and hashlib.sha256(raw_file).hexdigest() == identity['sha256'],
                        'archive file differs from public fingerprint')
    if assets is not None:
        root = Path(assets)
        require(not root.is_symlink() and {p.name for p in root.iterdir()} == expected_assets and
                all(p.is_file() and not p.is_symlink() for p in root.iterdir()), 'unexpected public asset')
        require((root / 'workflow-release-manifest.json').read_bytes() == manifest_bytes, 'public manifest bytes differ')
        sums = ''.join(hashlib.sha256((root / n).read_bytes()).hexdigest() + '  ' + n + '\n'
                       for n in sorted(expected_assets - {'SHA256SUMS'}))
        require((root / 'SHA256SUMS').read_text() == sums, 'SHA256SUMS differs')
    return {'release_tag': manifest['release_tag'], 'workflows_checked': len(workflows),
            'files_checked': sum(len(w['files']) for w in workflows), 'assets_checked': assets is not None,
            'publication_verified': False, 'scientific_approval': False}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', required=True, type=Path)
    parser.add_argument('--pins', default='src/workflow-pins.json', type=Path)
    parser.add_argument('--assets', type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.manifest, args.pins, args.assets), indent=2))
