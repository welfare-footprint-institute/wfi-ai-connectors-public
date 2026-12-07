"""Publication checks reject modified or additional assets without network access."""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT/'scripts'/file)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module


checker = load('release_checker', 'verify-pilot-release.py')
published = load('publication_checker', 'verify-published-releases.py')
sha = lambda raw: hashlib.sha256(raw).hexdigest()


class ReleaseAssetsTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(); self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.assets = self.root/'assets'; self.assets.mkdir()
        text = b'Invented instructions\n'
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, 'w') as z:
            z.writestr('wfi-invented/SKILL.md', text)
        raw = stream.getvalue()
        files = {'SKILL.md': {'bytes': len(text), 'sha256': sha(text)}}
        item = {'id': 'invented', 'name': 'Invented', 'description': 'Synthetic check', 'package_id': 'wfi-invented',
                'package_version': '0.1-pilot.1', 'archive_name': 'wfi-invented.zip', 'archive_bytes': len(raw),
                'archive_sha256': sha(raw), 'files': files}
        url = 'https://github.com/welfare-footprint-institute/invented/releases/tag/v0.1'
        self.manifest = {'schema_version':'wfi.workflow-release/0.1', 'scientific_approval':False,
                         'release_tag':'v0.1', 'release_url':url,
                         'manifest_url':url.replace('/tag/', '/download/')+'/workflow-release-manifest.json', 'workflows':[item]}
        pin = {k:item[k] for k in ('name','description','package_id','package_version','archive_sha256')}
        pin.update(release=url, files={'SKILL.md':sha(text)})
        self.pins = self.root/'pins.json'; self.pins.write_text(json.dumps({'schema_version':'wfi.workflow-pins/0.1','workflows':{'invented':[pin]}}))
        self.file = self.root/'manifest.json'; self.file.write_text(json.dumps(self.manifest))
        (self.assets/'workflow-release-manifest.json').write_bytes(self.file.read_bytes())
        for suffix in ('zip','skill'): (self.assets/('wfi-invented.'+suffix)).write_bytes(raw)
        sums = ''.join(sha(p.read_bytes())+'  '+p.name+'\n' for p in sorted(self.assets.iterdir()))
        (self.assets/'SHA256SUMS').write_text(sums)

    def test_exact_assets_pass_without_claiming_publication(self):
        r = checker.verify(self.file, self.pins, self.assets)
        self.assertTrue(r['assets_checked']); self.assertFalse(r['publication_verified'])

    def test_corrupted_archive_and_extra_asset_are_rejected(self):
        path = self.assets/'wfi-invented.zip'; original=path.read_bytes()
        path.write_bytes(original+b'changed')
        with self.assertRaisesRegex(ValueError, 'archive identity'):
            checker.verify(self.file,self.pins,self.assets)
        path.write_bytes(original)
        (self.assets/'unintended-file.txt').write_text('must not be uploaded')
        with self.assertRaisesRegex(ValueError, 'unexpected public asset'):
            checker.verify(self.file,self.pins,self.assets)

    def test_changed_description_fails_against_reviewed_pins(self):
        self.manifest['workflows'][0]['description']='Changed instructions'
        self.file.write_text(json.dumps(self.manifest))
        with self.assertRaisesRegex(ValueError, 'differs from committed pins'):
            checker.verify(self.file,self.pins)

    def test_unavailable_publication_does_not_echo_network_details(self):
        with patch.object(published,'urlopen',side_effect=Exception('Sensitive redirect details')):
            with self.assertRaisesRegex(ValueError, '^Published pilot asset unavailable: workflow-release-manifest.json$'):
                published.verify_published(self.file,self.pins)
