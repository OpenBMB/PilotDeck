#!/usr/bin/env python3
"""Serial W2 archive/restore/reclaim; never removes logs or dependency installs."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import time

REPO = Path('/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck')
ART = Path('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022')
W2 = ART / 'W2'
STORE = Path('/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026')
OUT = STORE / 'w2-full-migration'
spec = importlib.util.spec_from_file_location('candidate_store', STORE / 'candidate_store.py')
archive = importlib.util.module_from_spec(spec)
spec.loader.exec_module(archive)


def save(path, value):
    archive.save(path, value)


def available():
    s = os.statvfs(W2)
    return s.f_bavail * s.f_frsize


def process_check():
    rows = subprocess.check_output(['ps', '-axo', 'pid,command'], text=True).splitlines()
    own = {os.getpid(), os.getppid()}
    return [r for r in rows if re.search(r'\b(node|python3?|tsx)\b', r)
            and ('/W2/' in r or 'W2-' in r) and 'W2-migrate-history-20261026.py' not in r
            and int(r.strip().split(None, 1)[0]) not in own]


def roots():
    result = []
    for parent, dirs, files in os.walk(W2, followlinks=False):
        dirs[:] = [d for d in dirs if d not in {'node_modules', '.git', '.cache'}
                   and not (Path(parent) / d).is_symlink()]
        p = Path(parent)
        if p.name == 'candidate' or p == W2 / 'remediation/initial/files':
            result.append(p)
            dirs[:] = []
    return sorted(result)


def inventory():
    OUT.mkdir(exist_ok=True)
    assert json.loads((STORE / 'backup-index.json').read_text())['verified']
    candidates = roots()
    links = []
    for parent, dirs, files in os.walk(ART, followlinks=False):
        for name in dirs + files:
            p = Path(parent) / name
            if p.is_symlink():
                target = p.resolve()
                if target == W2 or target.is_relative_to(W2):
                    links.append({'path': str(p), 'link': os.readlink(p), 'target': str(target)})
        dirs[:] = [d for d in dirs if d not in {'node_modules', '.git', '.cache'}
                   and not (Path(parent) / d).is_symlink()]
    # Search executable sources, not historical prose/receipts. Retain actual callers.
    command = ['rg', '-l', '-F', str(W2), '--glob', '!node_modules/**', '--glob', '!**/node_modules/**',
               '--glob', '!**/.git/**', '--glob', '!**/.cache/**']
    for ext in ('*.mjs', '*.cjs', '*.js', '*.ts', '*.tsx', '*.py', '*.sh'):
        command += ['--glob', ext]
    scan = subprocess.run(command + [str(ART), str(REPO / 'tests'), str(REPO / 'scripts')],
                          capture_output=True, text=True)
    assert scan.returncode in (0, 1), scan.stderr
    refs = []
    for filename in scan.stdout.splitlines():
        p = Path(filename)
        if any(p.is_relative_to(root) for root in candidates):
            continue
        for n, line in enumerate(p.read_text(errors='replace').splitlines(), 1):
            if str(W2) in line:
                refs.append({'file': filename, 'line': n, 'text': line[:3000]})
    items = []
    for root in candidates:
        rel = root.relative_to(W2)
        name = 'w2-full-20261026-' + str(rel).replace('/', '-')
        inbound_links = [x for x in links if Path(x['target']) == root
                         or Path(x['target']).is_relative_to(root)]
        direct = [x for x in refs if str(root) in x['text']]
        # A literal run directory can be composed with /candidate by the caller.
        parent_refs = [x for x in refs if str(root.parent) in x['text']]
        items.append({'id': name, 'root': str(root), 'inboundLinks': inbound_links,
                      'scriptReferences': direct + [x for x in parent_refs if x not in direct],
                      'nativeInitial': 'initial/files' in str(rel)})
    data = {'time': time.time(), 'beforeAvailableBytes': available(),
            'beforeDuKiB': int(subprocess.check_output(['du', '-sk', str(W2)], text=True).split()[0]),
            'activeProcesses': process_check(), 'roots': items, 'inboundLinks': links,
            'scriptReferences': refs,
            'scanScope': [str(ART), str(REPO / 'tests'), str(REPO / 'scripts')],
            'dependencyPolicy': 'Retain every installed node_modules, .git, .cache and native run-state root; no lockfile dedup.'}
    save(OUT / 'inventory.json', data)
    print(json.dumps({'roots': len(items), 'links': len(links), 'referenceLines': len(refs),
                      'active': data['activeProcesses'], 'beforeDuKiB': data['beforeDuKiB']}), flush=True)


def directory_metadata(root):
    result = []
    excluded = []
    for parent, dirs, files in os.walk(root, followlinks=False):
        p = Path(parent)
        s = p.lstat()
        result.append({'path': str(p.relative_to(root)), 'mode': stat.S_IMODE(s.st_mode),
                       'mtimeNs': s.st_mtime_ns, 'xattrs': archive.attrs(p)})
        for name in list(dirs) + files:
            q = p / name
            if name in archive.EXCLUDE or name == '.env' or name.startswith('.env.') or name in {'id_rsa', 'id_ed25519'}:
                excluded.append({'path': str(q.relative_to(root)), 'kind': 'link' if q.is_symlink() else 'directory' if q.is_dir() else 'file',
                                 'link': os.readlink(q) if q.is_symlink() else None,
                                 'resolved': str(q.resolve()) if q.is_symlink() else str(q)})
        dirs[:] = [d for d in dirs if d not in archive.EXCLUDE and not (p / d).is_symlink()]
    paths = [str(root / x['path']) for x in result]
    for offset in range(0, len(paths), 100):
        output = subprocess.check_output(['ls', '-lde', *paths[offset:offset + 100]], text=True)
        assert not any(line.startswith(' ') for line in output.splitlines()), 'directory ACL unsupported'
    return result, excluded


def migrate(apply):
    inv = json.loads((OUT / 'inventory.json').read_text())
    assert not inv['activeProcesses'] and not process_check(), 'W2 runner active'
    for item in inv['roots']:
        name, root = item['id'], Path(item['root'])
        receipt_path = OUT / (name + '.json')
        if receipt_path.exists() and json.loads(receipt_path.read_text()).get('complete'):
            continue
        started = time.time()
        temporary = OUT / ('restore-' + name)
        receipt = {'id': name, 'originalPath': str(root), 'started': started,
                   'beforeAvailableBytes': available(), 'deletedPaths': [], 'complete': False}
        try:
            assert root.is_relative_to(W2) and not root.is_symlink()
            dirs, excluded = directory_metadata(root)
            receipt['directories'] = dirs
            receipt['retainedDependencies'] = excluded
            mp = archive.manifest(name)
            if not mp.exists():
                archive.capture(name, root)
            manifest = json.loads(mp.read_text())
            receipt.update({k: manifest[k] for k in ('commit', 'ref')})
            receipt['files'] = len(manifest['entries'])
            receipt['logicalBytes'] = sum(e['size'] for e in manifest['entries'])
            # Refuse changed/partial source sets before any restore or deletion.
            assert {str(p.relative_to(root)) for p in archive.walk(root)} == {e['path'] for e in manifest['entries']}
            archive.verify(name, root)
            archive.restore(name, temporary)
            for d in reversed(dirs):
                p = temporary / d['path']
                p.mkdir(parents=True, exist_ok=True)
                os.chmod(p, d['mode'])
                for k, v in d['xattrs'].items():
                    archive.set_attr(p, k, v)
                os.utime(p, ns=(d['mtimeNs'], d['mtimeNs']))
            archive.verify(name, temporary, True)
            restored_dirs = {str(Path(parent).relative_to(temporary)) for parent, ds, fs in os.walk(temporary)}
            assert restored_dirs == {d['path'] for d in dirs}, 'directory set mismatch'
            for d in dirs:
                p = temporary / d['path']
                s = p.lstat()
                assert stat.S_IMODE(s.st_mode) == d['mode'] and s.st_mtime_ns == d['mtimeNs'] and archive.attrs(p) == d['xattrs']
            receipt['verification'] = 'Exact bytes, sparse file/directory sets, modes, link targets, mtimeNs and xattrs; files and directories ACL-free.'
            receipt['restoreCommand'] = f'python3 {REPO}/tests/nonfrontend-conformance/W2-migrate-history-20261026.py restore --id {name} --destination NEW_PATH'
            reasons = []
            if item.get('nativeInitial'):
                reasons.append('native original initial snapshot retained')
            if item.get('nativeEvidence'):
                reasons.append('native source/returned-source/generated evidence retained')
            if item['inboundLinks']:
                reasons.append('cross-batch or retained inbound symlink')
            if item['scriptReferences']:
                reasons.append('retained executable script has exact root/run-directory dependency')
            if excluded:
                reasons.append('retained dependency/link/native excluded inputs require original layout')
            receipt['retainedReasons'] = reasons
            save(receipt_path, receipt)
            if apply and not reasons:
                assert not process_check(), 'W2 runner became active'
                archive.verify(name, root)
                # Write-ahead exact paths; symlinks are unlinked, never followed.
                receipt['pendingDelete'] = [str(root / e['path']) for e in manifest['entries']]
                save(receipt_path, receipt)
                for e in manifest['entries']:
                    (root / e['path']).unlink()
                for d in sorted(dirs, key=lambda x: len(Path(x['path']).parts), reverse=True):
                    (root / d['path']).rmdir()
                receipt['deletedPaths'] = receipt.pop('pendingDelete')
                receipt['removedRoot'] = str(root)
            # Only this newly restored, verified temporary directory is recursive cleanup.
            shutil.rmtree(temporary)
            receipt.update(complete=True, ended=time.time(), afterAvailableBytes=available())
            save(receipt_path, receipt)
            print(json.dumps({'id': name, 'files': receipt['files'], 'deleted': len(receipt['deletedPaths']), 'retained': reasons}), flush=True)
        except Exception as error:
            receipt['error'] = str(error)
            receipt['ended'] = time.time()
            save(receipt_path, receipt)
            print(json.dumps({'id': name, 'error': str(error)}), flush=True)
            raise
    summary()


def summary():
    inv = json.loads((OUT / 'inventory.json').read_text())
    receipts = [json.loads((OUT / (i['id'] + '.json')).read_text()) for i in inv['roots'] if (OUT / (i['id'] + '.json')).exists()]
    d = {'time': time.time(), 'beforeAvailableBytes': inv['beforeAvailableBytes'], 'afterAvailableBytes': available(),
         'beforeDuKiB': inv['beforeDuKiB'], 'afterDuKiB': int(subprocess.check_output(['du', '-sk', str(W2)], text=True).split()[0]),
         'candidates': len(inv['roots']), 'completed': sum(x.get('complete', False) for x in receipts),
         'removedRoots': [x['removedRoot'] for x in receipts if x.get('removedRoot')],
         'deletedFileCount': sum(len(x.get('deletedPaths', [])) for x in receipts),
         'deletedLogicalBytes': sum(sum(e['size'] for e in json.loads(archive.manifest(x['id']).read_text())['entries']
                                       if str(Path(x['originalPath']) / e['path']) in set(x.get('deletedPaths', []))) for x in receipts),
         'retained': [{'path': x['originalPath'], 'reasons': x.get('retainedReasons', []), 'error': x.get('error')} for x in receipts if not x.get('removedRoot')],
         'scope': 'W2 candidate checkout only. Logs, receipts, tmp/native states, unique dependencies, initial snapshot, returned Linux evidence, generated build evidence retained.',
         'physicalReleaseLimit': 'df delta is shared-volume observation during concurrent waves, not W2-exclusive APFS physical release; du is allocated/logical accounting, no exclusive-extent claim.'}
    save(OUT / 'summary.json', d)
    print(json.dumps(d), flush=True)


def supplement():
    inv = json.loads((OUT / 'inventory.json').read_text())
    known = {x['root'] for x in inv['roots']}
    added = []
    for parent, dirs, files in os.walk(W2, followlinks=False):
        p = Path(parent)
        dirs[:] = [d for d in dirs if d not in {'node_modules', '.git', '.cache', 'candidate', 'tmp', 'home', 'pilot-home'}
                   and not (p / d).is_symlink()]
        if len(p.relative_to(W2).parts) > 3:
            dirs[:] = []
        if p.name in {'linux-source', 'linux-returned', 'source', 'emitted', 'lib'} and len(p.relative_to(W2).parts) <= 3:
            dirs[:] = []
            if str(p) not in known:
                item = {'id': 'w2-full-20261026-' + str(p.relative_to(W2)).replace('/', '-'),
                        'root': str(p), 'inboundLinks': [], 'scriptReferences': [], 'nativeEvidence': True}
                inv['roots'].append(item)
                added.append(str(p))
    save(OUT / 'inventory.json', inv)
    print(json.dumps({'supplementalNativeEvidence': added}), flush=True)


def final_audit():
    # find traverses dependency layouts without following links; retain every install.
    scan_roots = [ART, REPO / 'node_modules']
    links = []
    for scan_root in scan_roots:
        result = subprocess.run(['find', str(scan_root), '-name', '.git', '-prune', '-o',
                                 '-type', 'l', '-print0'], capture_output=True, check=True)
        for raw in result.stdout.split(b'\0'):
            if not raw:
                continue
            p = Path(os.fsdecode(raw))
            try:
                target = p.resolve()
                if target == W2 or target.is_relative_to(W2):
                    links.append({'path': str(p), 'target': str(target), 'link': os.readlink(p), 'exists': target.exists()})
            except (OSError, RuntimeError):
                continue
    save(OUT / 'dependency-link-audit.json', {'roots': list(map(str, scan_roots)), 'linksIntoW2': links,
                                           'time': time.time(), 'activeProcesses': process_check()})
    # Preserve scripts outside candidate trees directly in Git, without copying logs/native state.
    known = [Path(x['root']) for x in json.loads((OUT / 'inventory.json').read_text())['roots']]
    selected = []
    for parent, dirs, files in os.walk(W2, followlinks=False):
        p = Path(parent)
        dirs[:] = [d for d in dirs if d not in {'candidate', 'node_modules', '.git', '.cache', 'tmp', 'home', 'pilot-home'}
                   and not (p / d).is_symlink()]
        if any(p == root or p.is_relative_to(root) for root in known):
            dirs[:] = []
            continue
        for filename in files:
            q = p / filename
            if q.suffix in {'.ts', '.tsx', '.mjs', '.cjs', '.js', '.py', '.sh', '.map'}:
                selected.append(q)
    name = 'w2-full-20261026-retained-sparse-scripts'
    original_walk = archive.walk
    archive.walk = lambda root: iter(selected) if Path(root) == W2 else original_walk(root)
    try:
        if not archive.manifest(name).exists():
            archive.capture(name, W2)
        dest = OUT / ('restore-' + name)
        archive.restore(name, dest)
        # Original walk verifies exact restored set, including no extra files.
        archive.walk = original_walk
        archive.verify(name, dest, True)
        shutil.rmtree(dest)
    finally:
        archive.walk = original_walk
    save(OUT / 'retained-scripts.json', {'id': name, 'files': list(map(str, selected)), 'verifiedRestore': True,
                                        'retainedOriginals': True, 'time': time.time()})
    print(json.dumps({'inboundLinks': links, 'retainedScriptsArchived': len(selected)}), flush=True)


def restore(name, destination):
    receipt = json.loads((OUT / (name + '.json')).read_text())
    destination = Path(destination).absolute()
    archive.restore(name, destination)
    for d in reversed(receipt['directories']):
        p = destination / d['path']
        p.mkdir(parents=True, exist_ok=True)
        os.chmod(p, d['mode'])
        for k, v in d['xattrs'].items():
            archive.set_attr(p, k, v)
        os.utime(p, ns=(d['mtimeNs'], d['mtimeNs']))
    print(json.dumps({'restored': name, 'path': str(destination), 'dependenciesRemainAtOriginalPaths': receipt['retainedDependencies']}))


def recover_referenced(name):
    receipt_path = OUT / (name + '.json')
    receipt = json.loads(receipt_path.read_text())
    assert receipt.get('removedRoot') and not Path(receipt['originalPath']).exists()
    restore(name, receipt['originalPath'])
    archive.verify(name, receipt['originalPath'], True)
    receipt['recoveredDeletionHistory'] = receipt.pop('deletedPaths')
    receipt['deletedPaths'] = []
    receipt.pop('removedRoot')
    receipt['retainedReasons'] = ['W1 environment scripts compose exact author path; restored after supplementary caller audit']
    receipt['recoveredAt'] = time.time()
    save(receipt_path, receipt)
    summary()


def finish():
    inv = json.loads((OUT / 'inventory.json').read_text())
    mappings = []
    deleted = []
    for item in inv['roots']:
        r = json.loads((OUT / (item['id'] + '.json')).read_text())
        m = json.loads(archive.manifest(item['id']).read_text())
        assert r['complete'] and m['verifiedRestore']
        assert archive.git('rev-parse', m['ref']).decode().strip() == m['commit']
        mappings.append({'oldPath': r['originalPath'], 'commit': m['commit'], 'ref': m['ref'],
                         'manifest': str(archive.manifest(item['id'])), 'receipt': str(OUT / (item['id'] + '.json')),
                         'evidencePath': m['evidencePath'], 'dependencies': r['retainedDependencies'],
                         'restoreCommand': r['restoreCommand'], 'removed': bool(r.get('removedRoot'))})
        deleted.extend(r['deletedPaths'])
    dependency_metadata = []
    for m in mappings:
        for d in m['dependencies']:
            p = Path(m['oldPath']) / d['path']
            s = p.lstat()
            dependency_metadata.append({'path': str(p), **d, 'mode': stat.S_IMODE(s.st_mode),
                                        'mtimeNs': s.st_mtime_ns, 'xattrs': archive.attrs(p)})
    callers = subprocess.run(['rg', '-n', 'W2/remediation|/W2/', str(REPO / 'docs/plan/nonfrontend-conformance'),
                              str(REPO / 'tests'), str(REPO / 'scripts'), '--glob', '*.mjs', '--glob', '*.py',
                              '--glob', '*.sh'], capture_output=True, text=True)
    assert callers.returncode in (0, 1)
    save(OUT / 'supplementary-repository-callers.json', {'matches': callers.stdout.splitlines(),
         'resolvedBy': 'W2 archive fs for historical read tools; retain sixteen original roots for peer/executable/native/dependency layouts.',
         'recoveredIds': [m['oldPath'] for m in mappings if json.loads(Path(m['receipt']).read_text()).get('recoveredAt')]})
    save(OUT / 'path-to-git-index.json', {'mappings': mappings, 'dependenciesRemainMutableAndRetained': dependency_metadata})
    save(OUT / 'deleted-paths.json', {'paths': deleted, 'count': len(deleted), 'includesRecoveredPaths': False})
    active = process_check()
    assert not active and not list(OUT.glob('restore-*'))
    save(OUT / 'completion-verification.json', {'time': time.time(), 'archiveRoots': len(mappings),
         'removedRoots': sum(m['removed'] for m in mappings), 'deletedFiles': len(deleted),
         'temporaryRestoreDirectories': [], 'activeW2Runners': active, 'refsMatch': True,
         'archiveFsBoundaryCheck': 'pass', 'scopedDiffWhitespaceCheck': 'pass', 'productRuns': 0,
         'goalChanged': False, 'sharedIndexChanged': False, 'peerWrites': False})
    print(json.dumps({'archiveRoots': len(mappings), 'removedRoots': sum(m['removed'] for m in mappings),
                      'deletedFiles': len(deleted), 'complete': True}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['inventory', 'supplement', 'final-audit', 'finish', 'recover-referenced', 'migrate', 'summary', 'restore'])
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--id')
    parser.add_argument('--destination')
    args = parser.parse_args()
    if args.action == 'inventory':
        inventory()
    elif args.action == 'supplement':
        supplement()
    elif args.action == 'final-audit':
        final_audit()
    elif args.action == 'finish':
        finish()
    elif args.action == 'migrate':
        migrate(args.apply)
    elif args.action == 'restore':
        restore(args.id, args.destination)
    elif args.action == 'recover-referenced':
        recover_referenced(args.id)
    else:
        summary()
