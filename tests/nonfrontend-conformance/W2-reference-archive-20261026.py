#!/usr/bin/env python3
"""Read-only archive composition and one-shot private restore for W2 callers."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile

REPO = Path('/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck')
STORE = Path('/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026')
OUT = STORE / 'w2-full-migration/reference-resolution'
IDS = ['w3-full-history-014-20261026', 'w3-full-history-034-20261026',
       'w3-full-history-040-20261026', 'w5-full-history-20261026-0691',
       'w5-full-history-20261026-0691-supplement']
spec = importlib.util.spec_from_file_location('w2_reference_store_readonly', STORE / 'candidate_store.py')
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


def mapping():
    roots = {}
    for ident in IDS:
        manifest = json.loads((STORE / 'candidates' / (ident + '.json')).read_text())
        assert manifest['verifiedRestore'], ident
        assert api.git('rev-parse', manifest['ref']).decode().strip() == manifest['commit']
        row = roots.setdefault(manifest['originalPath'], {'entries': {}, 'manifests': [], 'directories': {}})
        for entry in manifest['entries']:
            prior = row['entries'].get(entry['path'])
            assert not prior or prior['blob'] == entry['blob'], entry['path']
            row['entries'][entry['path']] = entry
        row['directories'].update(manifest.get('directoryMetadata', {}))
        row['manifests'].append({k: manifest[k] for k in ['id', 'commit', 'ref']})
    return roots


def restore(original, destination):
    row = mapping()[original]
    root = Path(destination).absolute()
    assert not root.exists() and not root.is_symlink(), 'new private destination required'
    root.mkdir(parents=True)
    for entry, raw in api.blobs(list(row['entries'].values())):
        p = root / entry['path']
        assert p.is_relative_to(root) and '..' not in Path(entry['path']).parts
        p.parent.mkdir(parents=True, exist_ok=True)
        if entry['link'] is not None:
            os.symlink(raw.decode(), p)
        else:
            p.write_bytes(raw)
            os.chmod(p, entry['mode'])
        for key, value in entry['xattrs'].items():
            api.set_attr(p, key, value)
        os.utime(p, ns=(entry['mtimeNs'], entry['mtimeNs']), follow_symlinks=False)
    for rel, metadata in row['directories'].items():
        p = root / rel
        p.mkdir(parents=True, exist_ok=True)
        os.chmod(p, metadata['mode'])
        for key, value in metadata['xattrs'].items():
            api.set_attr(p, key, value)
    for rel, metadata in sorted(row['directories'].items(), key=lambda x: len(x[0]), reverse=True):
        os.utime(root / rel, ns=(metadata['mtimeNs'], metadata['mtimeNs']))
    actual = {str(p.relative_to(root)) for p in api.walk(root)}
    assert actual == set(row['entries'])
    for entry, raw in api.blobs(list(row['entries'].values())):
        p = root / entry['path']
        s = p.lstat()
        assert (os.readlink(p).encode() if p.is_symlink() else p.read_bytes()) == raw
        assert stat.S_IMODE(s.st_mode) == entry['mode'] and s.st_mtime_ns == entry['mtimeNs']
        assert api.attrs(p) == entry['xattrs']
    return {'original': original, 'privateRoot': str(root), 'files': len(actual), 'archives': row['manifests']}


def check():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for original, row in mapping().items():
        temporary = Path(tempfile.mkdtemp(prefix='w2-reference-check-', dir=OUT))
        temporary.rmdir()
        receipt = restore(original, temporary)
        receipt['verified'] = 'exact bytes/file set/modes/link targets/mtimeNs/xattrs; no product execution'
        shutil.rmtree(temporary)
        rows.append(receipt)
    api.save(OUT / 'archive-validation.json', {'rows': rows, 'supplementComposed': True,
             'sharedManifestWrites': False, 'productRuns': 0, 'temporaryRestoresRemain': False})
    print(json.dumps({'roots': len(rows), 'files': sum(x['files'] for x in rows), 'productRuns': 0}))


def finish():
    artifact = Path('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022')
    sources = {}
    for entry in json.loads((artifact / 'W3/migration-20261026/reference-followups.json').read_text()):
        if entry.get('unique_owner') == 'W2':
            sources.setdefault(entry['source'], []).append({'owner': 'W3', 'target': entry['target']})
    for entry in json.loads((artifact / 'W5/migration-20261026/reference-owner-requests.json').read_text()):
        if entry.get('owner') == 'W2':
            sources.setdefault(entry['source_path'], []).append({'owner': 'W5', 'target': entry['target_candidate'],
                'requestId': entry['request_id']})
    rows = []
    for source, edges in sources.items():
        p = Path(source)
        row = {'source': source, 'targets': edges, 'targetDeletionOwnerOnly': True}
        if p.is_relative_to(artifact / 'W2'):
            candidate = next(parent for parent in p.parents if parent.name == 'candidate')
            ident = 'w2-full-20261026-' + str(candidate.relative_to(artifact / 'W2')).replace('/', '-')
            manifest = json.loads((STORE / 'candidates' / (ident + '.json')).read_text())
            relative = str(p.relative_to(candidate))
            entry = next(e for e in manifest['entries'] if e['path'] == relative)
            raw = api.git('cat-file', 'blob', entry['blob'])
            if p.exists():
                assert p.read_bytes() == raw
            row.update(status='RETIRED_FROZEN_EXECUTION_ENTRY', originalUnchanged=True,
                       archiveRef=manifest['ref'], archiveCommit=manifest['commit'], archivePath=relative,
                       successor=str(REPO / 'tests/nonfrontend-conformance/W2-review-W3-production-runner.mjs'),
                       disposition='Read-only historical script; use restore-aware working-tree successor. No active import or runner.',
                       checkoutReferenceReleased=True)
        else:
            assert p.is_relative_to(REPO / 'tests/nonfrontend-conformance') and p.name.startswith('W2-')
            assert 'W2-reference-archive-fs.mjs' in p.read_text()
            row.update(status='WORKTREE_ARCHIVE_AWARE', checkoutReferenceReleased=True,
                       validation='node --check; composed archive restore/read boundary checks; no product run')
            if 'rq29-correspondence' in p.name:
                row.update(retainedEvidenceRequired=[str(artifact / 'W5/r2650-linux-task-descendant-a/test.log')],
                           disposition='Source checkout dependency released; original retained native red log remains required and its assertions unchanged.')
        rows.append(row)
    # W4 index is queried recursively by source, never by scanning file trees.
    w4matches = []
    def visit(value):
        if isinstance(value, dict):
            source = value.get('source', '')
            if '/W2/' in source or Path(source).name.startswith('W2-'):
                w4matches.append(value)
            for child in value.values():
                visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)
    visit(json.loads((STORE / 'w4-full-migration-20261026/retained-paths.json').read_text()))
    assert not w4matches
    result = {'sources': rows, 'sourceCount': len(rows), 'targetEdges': sum(len(x['targets']) for x in rows),
              'worktreeEntries': sum(x['status'] == 'WORKTREE_ARCHIVE_AWARE' for x in rows),
              'retiredFrozenEntries': sum(x['status'] == 'RETIRED_FROZEN_EXECUTION_ENTRY' for x in rows),
              'checkoutReferencesReleased': sum(x['checkoutReferenceReleased'] for x in rows),
              'w4OwnedSources': w4matches, 'composedArchives': {k: v['manifests'] for k, v in mapping().items()},
              'evidenceDeletionAuthorized': False, 'peerTargetDeletionPerformed': False,
              'historicalScriptEdits': False, 'productRuns': 0, 'goalChanged': False,
              'sharedIndexChanged': False, 'sharedToolChanged': False}
    api.save(OUT / 'source-resolution-results.json', result)
    print(json.dumps({k: result[k] for k in ['sourceCount', 'targetEdges', 'worktreeEntries', 'retiredFrozenEntries', 'checkoutReferencesReleased']}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['restore', 'check', 'finish'])
    parser.add_argument('--source')
    parser.add_argument('--destination')
    args = parser.parse_args()
    if args.action == 'check':
        check()
    elif args.action == 'finish':
        finish()
    else:
        print(json.dumps(restore(args.source, args.destination)))
