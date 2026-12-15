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
catalogue_builder = load('catalogue_builder', 'build-pilot-catalogue.py')
sha = lambda raw: hashlib.sha256(raw).hexdigest()


class ReleaseAssetsTests(unittest.TestCase):
    def test_owner_v32_preparation_keeps_all_nine_tool_pins_and_replaces_only_unissued_neuro_checker(self):
        repo=Path(__file__).resolve().parents[1]
        old=json.loads((repo/'releases/workflow-pilot-2026-12-10.1.pins.json').read_text())
        new=repo/'releases/workflow-pilot-2026-12-10.2.pins.json'
        pins=json.loads(new.read_text())
        for tool,records in old['workflows'].items():
            if tool!='neurophilosopher':self.assertEqual(pins['workflows'][tool],records)
        self.assertEqual(len(pins['workflows']['neurophilosopher']),1)
        self.assertEqual(pins['workflows']['neurophilosopher'][0]['package_version'],'wfi-neurophilosopher/0.1.1-pilot.1')
        manifest=repo/'releases/workflow-pilot-2026-12-10.2.json'
        checker.verify(manifest,new)
        workflow=json.loads(manifest.read_text())['workflows'][0]
        raw_source=workflow['files']['ORIGINAL_INSTRUCTIONS_V32.md']
        self.assertEqual(raw_source,{'bytes':4949,'sha256':'986a7b1827bd9e14d9495b93bcbe21cdd358b8a290835a9f4f828c705aa5c4ff'})
        self.assertNotEqual(workflow['archive_sha256'],old['workflows']['neurophilosopher'][0]['archive_sha256'])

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

    def test_verification_url_is_bound_to_same_tag_and_repository(self):
        source = 'https://raw.githubusercontent.com/welfare-footprint-institute/invented/v0.1/releases/v0.1.json'
        self.manifest['verification_url'] = source
        self.file.write_text(json.dumps(self.manifest))
        checker.verify(self.file, self.pins)
        for changed in [source.replace('/v0.1/', '/main/'), source.replace('/invented/', '/unlisted/'), source + '?revision=new']:
            self.manifest['verification_url'] = changed
            self.file.write_text(json.dumps(self.manifest))
            with self.assertRaisesRegex(ValueError, 'exact same public release tag'):
                checker.verify(self.file, self.pins)

    def with_tagged_verification_source(self):
        source = 'https://raw.githubusercontent.com/welfare-footprint-institute/invented/v0.1/releases/v0.1.json'
        self.manifest['verification_url'] = source
        self.file.write_text(json.dumps(self.manifest))
        (self.assets/'workflow-release-manifest.json').write_bytes(self.file.read_bytes())
        sums = ''.join(sha(p.read_bytes())+'  '+p.name+'\n' for p in sorted(self.assets.iterdir()) if p.name != 'SHA256SUMS')
        (self.assets/'SHA256SUMS').write_text(sums)
        return source

    def test_published_tagged_source_must_match_exact_release_bytes(self):
        source = self.with_tagged_verification_source()
        def fetched(url, timeout):
            return io.BytesIO(self.file.read_bytes() if url == source else (self.assets/url.rsplit('/',1)[1]).read_bytes())
        with patch.object(published,'urlopen',side_effect=fetched):
            result = published.verify_published(self.file,self.pins)
            self.assertTrue(result['publication_verified'])
            self.assertTrue(result['tagged_verification_source_checked'])
        target=self.root/'verified-copy'
        with patch.object(published,'urlopen',side_effect=fetched):
            published.verify_published(self.file,self.pins,target)
            self.assertEqual({p.name:p.read_bytes() for p in target.iterdir()},
                             {p.name:p.read_bytes() for p in self.assets.iterdir()})
            with self.assertRaisesRegex(ValueError,'new verified asset directory'):
                published.verify_published(self.file,self.pins,target)
        def changed(url, timeout):
            return io.BytesIO(b' '+self.file.read_bytes()) if url == source else fetched(url,timeout)
        with patch.object(published,'urlopen',side_effect=changed):
            with self.assertRaisesRegex(ValueError,'Tagged verification source differs'):
                published.verify_published(self.file,self.pins)

    def test_unavailable_tagged_source_does_not_echo_network_details(self):
        source = self.with_tagged_verification_source()
        def fetched(url, timeout):
            if url == source: raise Exception('Sensitive redirect details')
            return io.BytesIO((self.assets/url.rsplit('/',1)[1]).read_bytes())
        with patch.object(published,'urlopen',side_effect=fetched):
            with self.assertRaisesRegex(ValueError,'^Tagged verification source unavailable$'):
                published.verify_published(self.file,self.pins)

    def test_unavailable_publication_does_not_echo_network_details(self):
        with patch.object(published,'urlopen',side_effect=Exception('Sensitive redirect details')):
            with self.assertRaisesRegex(ValueError, '^Published pilot asset unavailable: workflow-release-manifest.json$'):
                published.verify_published(self.file,self.pins)

    def test_multiple_publications_keep_original_identity_and_require_complete_active_inventory(self):
        # A newly distributed tool has its own publication; old assets/checkers
        # remain bound to their original release rather than being relabelled.
        second_assets=self.root/'second';second_assets.mkdir()
        text=b'Another invented workflow\n';stream=io.BytesIO()
        with zipfile.ZipFile(stream,'w') as z:z.writestr('wfi-second/SKILL.md',text)
        raw=stream.getvalue();url=self.manifest['release_url'].replace('/v0.1','/v0.2')
        item={**self.manifest['workflows'][0],'id':'second','name':'Second','package_id':'wfi-second',
              'archive_name':'wfi-second.zip','archive_bytes':len(raw),'archive_sha256':sha(raw),
              'files':{'SKILL.md':{'bytes':len(text),'sha256':sha(text)}}}
        manifest={**self.manifest,'release_tag':'v0.2','release_url':url,
                  'manifest_url':url.replace('/tag/','/download/')+'/workflow-release-manifest.json','workflows':[item]}
        path=self.root/'second.json';path.write_text(json.dumps(manifest))
        (second_assets/'workflow-release-manifest.json').write_bytes(path.read_bytes())
        for suffix in ['zip','skill']:(second_assets/('wfi-second.'+suffix)).write_bytes(raw)
        (second_assets/'SHA256SUMS').write_text(''.join(sha(p.read_bytes())+'  '+p.name+'\n' for p in sorted(second_assets.iterdir())))
        pins=json.loads(self.pins.read_text());pin={k:item[k] for k in ['name','description','package_id','package_version','archive_sha256']}
        pins['workflows']['second']=[{**pin,'release':url,'files':{'SKILL.md':sha(text)}}];self.pins.write_text(json.dumps(pins))
        # Retained single-publication verification still requires exact pins.
        checker.verify(self.file,self.pins,self.assets)
        def fetched(url,timeout):
            folder=second_assets if '/v0.2/' in url else self.assets
            return io.BytesIO((folder/url.rsplit('/',1)[1]).read_bytes())
        with patch.object(catalogue_builder.published,'urlopen',side_effect=fetched):
            output=self.root/'catalogue.json';catalogue_builder.build([self.file,path],self.pins,output)
            workflows=json.loads(output.read_text())['workflows']
            self.assertEqual([w['id'] for w in workflows],['invented','second'])
            self.assertEqual(workflows[0]['archive_sha256'],self.manifest['workflows'][0]['archive_sha256'])
            self.assertEqual(workflows[1]['files']['SKILL.md']['text'],text.decode())
            missing=self.root/'missing.json'
            with self.assertRaisesRegex(ValueError,'complete pinned tool inventory'):
                catalogue_builder.build(self.file,self.pins,missing)
            self.assertFalse(missing.exists())
            duplicate=self.root/'duplicate.json'
            with self.assertRaisesRegex(ValueError,'Duplicate active workflow'):
                catalogue_builder.build([self.file,self.file,path],self.pins,duplicate)
            self.assertFalse(duplicate.exists())

    def test_explicit_active_version_replaces_one_tool_without_rewriting_old_publication(self):
        import copy
        new=copy.deepcopy(self.manifest);new['release_tag']='v0.2';new['release_url']=new['release_url'].replace('/v0.1','/v0.2')
        new['manifest_url']=new['manifest_url'].replace('/v0.1/','/v0.2/');new['workflows'][0]['package_version']='0.2-pilot.1'
        path=self.root/'next.json';path.write_text(json.dumps(new));assets=self.root/'next-assets';assets.mkdir()
        for p in self.assets.iterdir():
            if p.name!='SHA256SUMS':(assets/p.name).write_bytes(path.read_bytes() if p.name=='workflow-release-manifest.json' else p.read_bytes())
        (assets/'SHA256SUMS').write_text(''.join(sha(p.read_bytes())+'  '+p.name+'\n' for p in sorted(assets.iterdir())))
        pins=json.loads(self.pins.read_text());pin=copy.deepcopy(pins['workflows']['invented'][0]);pin.update(package_version='0.2-pilot.1',release=new['release_url']);pins['workflows']['invented'].insert(0,pin);self.pins.write_text(json.dumps(pins))
        selected=self.root/'active.json';selected.write_text(json.dumps({'invented':'0.2-pilot.1'}))
        def fetched(url,timeout):return io.BytesIO(((assets if '/v0.2/' in url else self.assets)/url.rsplit('/',1)[1]).read_bytes())
        with patch.object(catalogue_builder.published,'urlopen',side_effect=fetched):
            out=self.root/'selected.json';catalogue_builder.build([self.file,path],self.pins,out,selected)
            self.assertEqual(json.loads(out.read_text())['workflows'][0]['package_version'],'0.2-pilot.1')
            for i,versions in enumerate([{'invented':'missing'}, {'unknown':'0.2-pilot.1'}, {'invented':True}]):
                selected.write_text(json.dumps(versions));output=self.root/('bad'+str(i))
                with self.assertRaises(ValueError):catalogue_builder.build([self.file,path],self.pins,output,selected)
                self.assertFalse(output.exists())
            selected.write_text(json.dumps({'invented':'0.2-pilot.1'}))
            with self.assertRaisesRegex(ValueError,'Duplicate active'):catalogue_builder.build([self.file,path,path],self.pins,self.root/'duplicate-selected',selected)
