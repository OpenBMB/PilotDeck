#!/usr/bin/env python3
"""Independent exact-final assembly and authority review; no production intake."""
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time

REPO = Path('/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck')
ART = Path('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022')
STORE = Path('/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026')
NODE = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node'
BASE = 'w6-final-session-r89-20261026-a'
COMMIT = '1da8cda11b68819599d3a936886d3c6670c1dbbf'
ID = os.environ.get('W5_FINAL_REVIEW_ID', 'w5-final-r89-independent-20261026-b')
OUT = ART / 'W5/remediation' / ID
spec = importlib.util.spec_from_file_location('store', STORE / 'candidate_store.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


def save(name, value):
    (OUT / name).write_text(json.dumps(value, indent=2) + '\n')


def main():
    assert not OUT.exists()
    assert shutil.disk_usage(ART).free >= 10 * 1024 ** 3
    assert not (ART / 'W6/remediation/w6-unified-runner.lock').exists()
    assert json.loads(s.manifest(BASE).read_text())['commit'] == COMMIT
    lock = OUT.parent / 'w5-owner-lazy-review.lock'
    fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.write(fd, str(os.getpid()).encode())
    OUT.mkdir()
    seed, candidate = OUT / 'seed', OUT / 'PilotDeck'
    results, failure, capture, before, after = [], None, None, None, None
    try:
        author_root = ART / 'W6/remediation' / BASE
        inputs = json.loads((author_root / 'inputs.json').read_text())
        author = json.loads((author_root / 'receipt.json').read_text())
        assert author['candidate']['commit'] == COMMIT
        assert len(author['results']) == 12
        assert all(row['exit'] == 0 for row in author['results'])
        delta = s.git('diff', '--name-only', inputs['baseCommit'], COMMIT, '--', 'src').decode().splitlines()
        assert delta == ['src/agent/scope/AgentHandle.ts', 'src/agent/session/AgentSession.ts']
        for path in delta:
            assert s.git('rev-parse', COMMIT + ':' + path) == s.git('rev-parse', inputs['productionOverlay']['commit'] + ':' + path)
        save('exact-final-intake.json', {'inputs': inputs, 'authorReceipt': str(author_root / 'receipt.json'),
            'productionDeltaFromG': delta, 'exactR89ProducerBlobs': True})
        s.restore(BASE, seed)
        additions = ['tests/nonfrontend-conformance/W5-final-original-port-authority-20261026.spec.ts',
            str(Path(__file__).relative_to(REPO))]
        for path in additions:
            shutil.copy2(REPO / path, seed / path)
        original_graph = 'tests/nonfrontend-conformance/W5-j-owner-independent-20261026.spec.ts'
        (seed / original_graph).write_bytes(s.git('show', '1422a050fa260bb29f4613e66b3e5b3001aacf59:' + original_graph))
        additions.append(original_graph)
        capture = s.capture(ID, seed)
        changed = s.git('diff', '--name-only', COMMIT, capture['commit']).decode().splitlines()
        assert sorted(changed) == sorted(additions)
        save('capture.json', capture)
        save('source-comparison.json', {'finalCommit': COMMIT, 'reviewCommit': capture['commit'],
            'changedPaths': changed, 'productionUnchanged': True, 'originalRedsNotRewritten': True})
        s.restore(ID, candidate)
        before = s.verify(ID, candidate)
        for path, target in inputs['dependencies'].items():
            link = candidate / path
            link.parent.mkdir(parents=True, exist_ok=True)
            os.symlink(target, link)

        def args(file, pattern=None):
            return ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000',
                *(['--test-name-pattern=' + pattern] if pattern else []), 'tests/nonfrontend-conformance/' + file]

        roots = ['W5-final-original-port-authority-20261026.spec.ts', 'W3-review-W4-handle-session-r88-20261026.spec.ts',
            'W6-unified-session-producers-20261026.spec.ts', 'W6-session-producer-receiver-preparation-20261026.spec.ts',
            'W5-j-owner-independent-20261026.spec.ts']
        types = 'import ts from "typescript";const c=ts.readConfigFile("tsconfig.json",ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(' + json.dumps(['tests/nonfrontend-conformance/' + root for root in roots]) + ',{...o.options,noEmit:true,incremental:false});const d=[...o.errors,...ts.getPreEmitDiagnostics(p)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length}));process.exitCode=d.length?1:0;'
        jobs = [('types', ['--input-type=module', '-e', types], None),
            ('original-record-mutation-counterexamples', args(roots[1]), 3),
            ('independent-native-port-authority', args(roots[0]), 2),
            ('session-native-originals', args(roots[2], 'original session MCP'), 1),
            ('shared-native-originals', args(roots[2], 'original shared MCP'), 1),
            ('malformed-no-effect', args(roots[2], '^malformed'), 1),
            ('native-mcp-held', args(roots[2], '^original native MCP held'), 1),
            ('native-mcp-failed', args(roots[2], '^original native MCP failed'), 1),
            ('storage-held-replacement-invalidation', args(roots[3], 'during held Handle'), 1),
            ('storage-failed-cached-retention', args(roots[3], 'during failed Handle'), 1),
            ('independent-project-world-tool-graph', args(roots[4], '^W5 J actual project'), 1),
            ('original-project-inventory', args('W5-b-project-resource-inventory-20261026.spec.ts'), 1),
            ('original-deeper-inventory', args('W5-b-deeper-resource-inventory-20261026.spec.ts'), 1)]
        original = json.loads((ART / 'W6/remediation/final-integration-successor-k-20261026/verification-reviewed-integration/receipt.json').read_text())
        repair = next(row for row in original['results'] if row['id'] == 'repair686-original-six')['argv']
        jobs.append(('original-six-sop-order-regressions', repair, 6))
        for name, tail, expected in jobs:
            available = shutil.disk_usage(ART).free
            assert available >= 10 * 1024 ** 3
            data = OUT / name
            data.mkdir()
            env = {'PATH': str(Path(NODE).parent) + ':/usr/bin:/bin:/usr/sbin:/sbin', 'TZ': 'Asia/Shanghai', 'NODE_ENV': 'test',
                'TSX_DISABLE_CACHE': '1', 'PILOTDECK_TELEMETRY_DISABLED': '1', 'PILOTDECK_TELEMETRY_ENABLED': '0'}
            for key, directory in [('HOME', 'home'), ('PILOT_HOME', 'pilot-home'), ('TMPDIR', 'tmp'),
                ('W5_ARTIFACT_ROOT', 'scenes'), ('W6_ARTIFACT_ROOT', 'scenes'), ('W6_OWNER_ARTIFACT', 'scenes')]:
                env[key] = str(data / directory)
                Path(env[key]).mkdir(exist_ok=True)
            argv = ['/usr/bin/caffeinate', '-i', NODE, *tail]
            started, monotonic = time.time(), time.monotonic()
            try:
                run = subprocess.run(argv, cwd=candidate, env=env, capture_output=True, text=True, timeout=60)
                stdout, stderr, code, deadline = run.stdout, run.stderr, run.returncode, False
            except subprocess.TimeoutExpired as error:
                stdout = error.stdout.decode() if isinstance(error.stdout, bytes) else error.stdout or ''
                stderr = error.stderr.decode() if isinstance(error.stderr, bytes) else error.stderr or ''
                code, deadline = None, True
            (data / 'stdout.log').write_text(stdout)
            (data / 'stderr.log').write_text(stderr)
            counts = {key: int(match.group(1)) if (match := re.search(r'^# ' + key + r' (\d+)$', stdout, re.M)) else 0
                for key in ['tests', 'pass', 'fail', 'cancelled', 'skipped']}
            ok = code == 0 and not deadline and (expected is None or counts['pass'] == expected
                and counts['fail'] == counts['cancelled'] == counts['skipped'] == 0)
            results.append({'id': name, 'exit': code, 'deadline': deadline, 'seconds': time.monotonic() - monotonic,
                'startedEpoch': started, 'endedEpoch': time.time(), 'availableBytes': available, 'argv': argv,
                'env': env, 'counts': counts, 'expectedPass': expected, 'expectedOutcome': ok})
            save('progress.json', results)
            print(json.dumps({'id': name, 'exit': code, 'counts': counts, 'expectedOutcome': ok}), flush=True)
            if name == 'types' and not ok:
                break
        after = s.verify(ID, candidate)
    except Exception as error:
        failure = repr(error)
        raise
    finally:
        save('receipt.json', {'finalCandidate': COMMIT, 'candidate': capture, 'before': before, 'after': after,
            'results': results, 'failure': failure, 'allExpectedOutcomes': bool(results) and not failure and all(row['expectedOutcome'] for row in results),
            'productionEdits': False, 'providerRequests': 0, 'externalMcpRequests': 0,
            'nativeFixtureMcpCalls': sum(row['counts']['pass'] for row in results if row['id'] == 'independent-native-port-authority'),
            'globalCounts': '67/1096 unchanged', 'parentAcceptance': 0, 'wholeClausePass': False, 'fullGraphAccepted': False,
            'cronMultiwriterCrossProcessExpectedRevisionRequired': True, 'windows': 'USER_EXCLUDED_NOT_TESTED'})
        for path in [seed, candidate]:
            if path.exists() and (path == seed or after):
                shutil.rmtree(path)
        save('retirement.json', {'seedRemoved': not seed.exists(), 'sourceRetired': not candidate.exists(), 'evidenceRetained': True})
        os.close(fd)
        lock.unlink()
    return 0 if results and all(row['expectedOutcome'] for row in results) else 1


if __name__ == '__main__':
    raise SystemExit(main())
