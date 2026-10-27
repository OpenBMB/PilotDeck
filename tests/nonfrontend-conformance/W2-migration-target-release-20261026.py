#!/usr/bin/env python3
"""Consume persistent release receipts; reclaim only exact W2 targets."""
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import time

REPO = Path('/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck')
STORE = Path('/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026')
ART = Path('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022')
OUT = STORE / 'w2-full-migration'
spec = importlib.util.spec_from_file_location('w2_migration', REPO / 'tests/nonfrontend-conformance/W2-migrate-history-20261026.py')
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


def main():
    assert not worker.process_check()
    selected = ['encoder-presence-final01', 'environment-provider01', 'hook03-ownership04',
                'plugin-guards0233-02', 'ports03', 'tool-validator-final0233-02']
    live = set(json.loads((STORE / 'w1-full-migration-20261026/adapted-live-sources.json').read_text()))
    w1sources = {
        'encoder-presence-final01': ['check-0203.mjs'],
        'environment-provider01': ['reviews/W2/run-environment-1534.mjs', 'reviews/W2/check-environment-1534.mjs'],
        'hook03-ownership04': ['check-0103.mjs'],
        'plugin-guards0233-02': ['check-0303.mjs'],
        'tool-validator-final0233-02': ['check-0303.mjs'],
    }
    w4 = json.loads((STORE / 'w4-reference-phase2-20261026/results.json').read_text())
    release_sources = {}
    receipts = [STORE / 'w1-full-migration-20261026/reference-owner-results.json',
                STORE / 'w7-migration/reference-phase2-results.json',
                STORE / 'w8-full-migration-20261026/owned-reference-resolution.json',
                ART / 'W3/migration-20261026/owned-reference-results.json',
                ART / 'W5/migration-20261026/cross-owner-release-receipts.json',
                ART / 'W5/migration-20261026/owned-reference-results.json',
                STORE / 'w4-reference-phase2-20261026/results.json']
    for p in receipts:
        data = json.loads(p.read_text())
        rows = data.get('sources', []) if isinstance(data, dict) else data
        for r in rows:
            if 'source' in r:
                release_sources[r['source']] = {'receipt': str(p), 'status': r.get('status'), 'row': r}
    for source in live:
        release_sources[source] = {'receipt': str(STORE / 'w1-full-migration-20261026/adapted-live-sources.json'),
                                   'status': 'WORKTREE_ARCHIVE_ADAPTED'}
    release_sources[str(REPO / 'tests/nonfrontend-conformance/W2-review-W3-knowledge-selection-0916-runner.mjs')] = {
        'receipt': str(OUT / 'reference-resolution/source-resolution-results.json'), 'status': 'ARCHIVE_INPUT_OUTPUT_ONLY'}
    release_sources[str(REPO / 'tests/nonfrontend-conformance/W2-review-W3-plan-todo-mc02-20261026-runner.mjs')] = {
        'receipt': str(OUT / 'reference-resolution/source-resolution-results.json'), 'status': 'ARCHIVE_INPUT_OUTPUT_ONLY'}
    inventory = json.loads((OUT / 'inventory.json').read_text())
    results = []
    phase = OUT / 'target-release-phase3'
    phase.mkdir(exist_ok=True)
    for label in selected:
        ident = 'w2-full-20261026-remediation-' + label + '-candidate'
        receiptpath = OUT / (ident + '.json')
        record = json.loads(receiptpath.read_text())
        if record.get('phase3Reclaimed'):
            results.append(record['phase3Reclaimed'])
            continue
        root = Path(record['originalPath'])
        item = next(x for x in inventory['roots'] if x['id'] == ident)
        assert not record['retainedDependencies'] and not item['inboundLinks']
        sources = {x['file'] for x in item['scriptReferences']}
        sources.update(str(REPO / 'docs/plan/nonfrontend-conformance/W1/remediation' / s)
                       for s in w1sources.get(label, []))
        if label == 'ports03':
            source = str(REPO / 'docs/plan/nonfrontend-conformance/W4/remediation/model-contract-fixtures-1946.mjs')
            sources.add(source)
            assert any(r['source'] == source and not r.get('unresolved') and
                       any(t['target'] == str(root) for t in r['targets']) for r in w4['sources'])
        assert all(s in release_sources for s in sources), sorted(sources - release_sources.keys())
        consumed = [{'source': s, **{k: v for k, v in release_sources[s].items() if k != 'row'}} for s in sorted(sources)]
        assert all(x['status'] and any(word in x['status'] for word in ['RETIRED', 'REMOVED', 'ARCHIVE', 'RESTORE']) for x in consumed)
        worker.archive.verify(ident, root)
        assert {str(p.relative_to(root)) for p in worker.archive.walk(root)} == {e['path'] for e in json.loads(worker.archive.manifest(ident).read_text())['entries']}
        worker.directory_metadata(root)  # fresh directory ACL check
        temp = phase / ('restore-' + ident)
        worker.restore(ident, temp)
        worker.archive.verify(ident, temp)
        manifest = json.loads(worker.archive.manifest(ident).read_text())
        result = {'id': ident, 'root': str(root), 'time': time.time(), 'consumed': consumed,
                  'ref': manifest['ref'], 'commit': manifest['commit'],
                  'deletedPaths': [str(root / e['path']) for e in manifest['entries']],
                  'logicalBytes': sum(e['size'] for e in manifest['entries']),
                  'verification': 'fresh original byte/mode/mtime/xattr and exact set; private verified restore; no dependencies/incoming links; all indexed callers released'}
        worker.save(phase / (ident + '.json'), {**result, 'state': 'DELETE_PLANNED'})
        assert not worker.process_check()
        for e in manifest['entries']:
            (root / e['path']).unlink()
        for d in sorted(record['directories'], key=lambda x: len(Path(x['path']).parts), reverse=True):
            (root / d['path']).rmdir()
        shutil.rmtree(temp)
        record.update(deletedPaths=result['deletedPaths'], removedRoot=str(root), phase3Reclaimed=result,
                      retainedReasons=[], afterAvailableBytes=worker.available())
        worker.save(receiptpath, record)
        worker.save(phase / (ident + '.json'), {**result, 'state': 'RECLAIMED'})
        results.append(result)
        print(json.dumps({'target': label, 'deletedFiles': len(result['deletedPaths'])}), flush=True)
    for label in ['review-w3-knowledge-selection-0916', 'review-w3-knowledge-selection-0916-02',
                  'review-w3-plan-todo-mc02-20261026', 'review-w3-production0303-01']:
        ident = 'w2-full-20261026-remediation-' + label + '-candidate'
        rp = OUT / (ident + '.json')
        record = json.loads(rp.read_text())
        if record.get('phase3Partial'):
            continue
        item = next(x for x in inventory['roots'] if x['id'] == ident)
        sources = {x['file'] for x in item['scriptReferences']}
        assert all(s in release_sources for s in sources), sources - release_sources.keys()
        assert all(any(w in release_sources[s]['status'] for w in ['RETIRED', 'REMOVED', 'ARCHIVE', 'RESTORE']) for s in sources)
        root = Path(record['originalPath'])
        worker.archive.verify(ident, root)
        temp = phase / ('restore-' + ident)
        worker.restore(ident, temp)
        worker.archive.verify(ident, temp)
        manifest = json.loads(worker.archive.manifest(ident).read_text())
        paths = [str(root / e['path']) for e in manifest['entries']]
        result = {'id': ident, 'root': str(root), 'deletedPaths': paths, 'dependenciesPreserved': record['retainedDependencies'],
                  'sourceReceipts': [release_sources[s]['receipt'] for s in sorted(sources)],
                  'verification': 'exact archive/private restore; file-only reclaim; excluded paths and directory metadata preserved'}
        worker.save(phase / (ident + '-partial.json'), {**result, 'state': 'DELETE_PLANNED'})
        assert not worker.process_check()
        for entry in manifest['entries']:
            (root / entry['path']).unlink()
        # Keep the original directory graph and reset its recorded metadata.
        for d in reversed(record['directories']):
            p = root / d['path']
            for k, v in d['xattrs'].items():
                worker.archive.set_attr(p, k, v)
            import os
            os.chmod(p, d['mode'])
            os.utime(p, ns=(d['mtimeNs'], d['mtimeNs']))
        for dep in record['retainedDependencies']:
            p = root / dep['path']
            assert p.exists() or p.is_symlink()
        shutil.rmtree(temp)
        record.update(deletedPaths=paths, phase3Partial=result,
                      retainedReasons=['source files reclaimed; original excluded dependency/link/input and directory graph retained'])
        worker.save(rp, record)
        worker.save(phase / (ident + '-partial.json'), {**result, 'state': 'SOURCE_RECLAIMED_DEPENDENCIES_RETAINED'})
        print(json.dumps({'target': label, 'partialDeletedFiles': len(paths)}), flush=True)
    unresolved = []
    for item in inventory['roots']:
        record = json.loads((OUT / (item['id'] + '.json')).read_text())
        if record.get('removedRoot') or item.get('nativeInitial') or item.get('nativeEvidence'):
            continue
        missing = sorted({x['file'] for x in item['scriptReferences']} - release_sources.keys())
        unresolved.append({'target': item['root'], 'missingSourceRelease': missing,
                           'retainedDependencies': record['retainedDependencies'],
                           'next': 'Source owner releases exact frozen/worktree entry; retain dependency symlinks and excluded input until equivalent layout is supplied.'})
    worker.save(phase / 'results.json', {'targets': results, 'unresolved': unresolved,
                 'receiptIndexes': list(map(str, receipts)), 'newOwnedW8Requests': 0,
                 'wholeTargetDeletionRequiresAllSources': True, 'productRuns': 0})
    worker.save(phase / 'w1-owned-source-release.json', {
        'sourceCount': 2, 'edges': 4, 'w8OwnedSources': 0,
        'rows': [
            {'source': str(REPO / 'tests/nonfrontend-conformance/W2-remediation-update0233.mjs'),
             'target': str(ART / 'W1/remediation/encoder-assembly-review-0203/candidate'),
             'status': 'ARCHIVE_READ_CHECKOUT_RELEASED', 'archive': 'refs/candidate-archive/w1-full-20261026-016',
             'assertionsPreserved': True, 'verification': 'two original counterpart bytes equal Git'},
            {'source': str(REPO / 'tests/nonfrontend-conformance/W2-remediation-durable-admission27-runner.mjs'),
             'target': str(ART / 'W1/remediation/review-w2-native27/candidate'),
             'status': 'CHECKOUT_RELEASED_RETAIN_NATIVE_REVIEWER',
             'requiredEvidence': str(ART / 'W1/remediation/review-w2-native27/reviewer.spec.mjs'),
             'reason': 'Caller reads reviewer outside candidate only; original comparison unchanged'},
            {'target': str(ART / 'W1/snapshot'), 'status': 'PARENT_LABEL_FALSE_POSITIVE_CHECKOUT_RELEASED',
             'sources': ['W2-remediation-update0233.mjs', 'W2-remediation-durable-admission27-runner.mjs'],
             'reason': 'Neither source reads W1 snapshot; exact known source inspection, no scan'}],
        'targetDeletionOwnerOnly': True, 'productRuns': 0})
    worker.summary()
    worker.finish()


if __name__ == '__main__':
    main()
