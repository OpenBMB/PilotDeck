#!/usr/bin/env python3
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
BASE = 'w6-final-session-r89-20261026-c'
COMMIT = '9cd605e6f7f4f207bbd00ecb29a4b0230d3be8e9'
ID = os.environ.get('W5_AO_OWNER_ID', 'w5-ao-single-owner-20261026-b')
OUT = ART / 'W5/remediation' / ID
PRODUCTION = ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/createApplyHandler.ts']
TEST = 'tests/nonfrontend-conformance/W5-ao-single-owner-20261026.spec.ts'
spec = importlib.util.spec_from_file_location('store', STORE / 'candidate_store.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


def main():
    assert not OUT.exists()
    assert shutil.disk_usage(ART).free >= 10 * 1024 ** 3
    assert json.loads(s.manifest(BASE).read_text())['commit'] == COMMIT
    fd = os.open(OUT.parent / 'w5-owner-lazy-review.lock', os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.write(fd, str(os.getpid()).encode())
    OUT.mkdir()
    results, captures, verified, failure = [], {}, {}, None
    save = lambda name, value: (OUT / name).write_text(json.dumps(value, indent=2) + '\n')
    try:
        deps = json.loads((ART / 'W6/remediation' / BASE / 'inputs.json').read_text())['dependencies']
        for variant in ['original', 'successor']:
            if os.environ.get('W5_AO_SUCCESSOR_ONLY') and variant == 'original':
                continue
            seed = OUT / (variant + '-seed')
            candidate = OUT / variant
            s.restore(BASE, seed)
            additions = [TEST, str(Path(__file__).relative_to(REPO)),
                'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts',
                'tests/nonfrontend-conformance/W5-ao-apply-input-20261024.spec.ts',
                'tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts',
                'tests/nonfrontend-conformance/W5-ao-single-owner-agentloop-20261026.spec.ts']
            for file in additions + (PRODUCTION if variant == 'successor' else []):
                shutil.copy2(REPO / file, seed / file)
            archive = ID + '-' + variant
            capture = captures[variant] = s.capture(archive, seed)
            delta = s.git('diff', '--name-only', COMMIT, capture['commit'], '--', 'src').decode().splitlines()
            assert delta == (PRODUCTION if variant == 'successor' else [])
            s.restore(archive, candidate)
            verified[variant + 'Before'] = s.verify(archive, candidate)
            for file, target in deps.items():
                link = candidate / file
                link.parent.mkdir(parents=True, exist_ok=True)
                os.symlink(target, link)
            def test_args(file):
                return ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', file]
            roots = [TEST, 'tests/nonfrontend-conformance/W5-standalone-project-authority-20261026.spec.ts',
                'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts',
                'tests/nonfrontend-conformance/W5-ao-apply-input-20261024.spec.ts',
                'tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts']
            if os.environ.get('W5_AO_AGENTLOOP_ONLY'):
                roots = ['tests/nonfrontend-conformance/W5-ao-single-owner-agentloop-20261026.spec.ts']
            types = 'import ts from "typescript";const c=ts.readConfigFile("tsconfig.json",ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(' + json.dumps(roots) + ',{...o.options,noEmit:true,incremental:false});const d=[...o.errors,...ts.getPreEmitDiagnostics(p)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length}));process.exitCode=d.length?1:0;'
            jobs = [('types', ['--input-type=module', '-e', types], 0), ('owner-counterexamples', test_args(TEST), 1 if variant == 'original' else 0)]
            if variant == 'successor':
                jobs += [(Path(file).stem, test_args(file), 0) for file in roots[1:]]
            if os.environ.get('W5_AO_AGENTLOOP_ONLY'):
                jobs = [('types', ['--input-type=module', '-e', types], 0), ('actual-public-agentloop', test_args(roots[0]), 0)]
            for name, tail, expected_exit in jobs:
                available = shutil.disk_usage(ART).free
                assert available >= 10 * 1024 ** 3
                directory = OUT / (variant + '-' + name)
                directory.mkdir()
                env = {'PATH': str(Path(NODE).parent) + ':/usr/bin:/bin:/usr/sbin:/sbin', 'TZ': 'Asia/Shanghai', 'NODE_ENV': 'test',
                    'TSX_DISABLE_CACHE': '1', 'PILOTDECK_TELEMETRY_DISABLED': '1', 'PILOTDECK_TELEMETRY_ENABLED': '0'}
                for key, target in [('HOME', 'home'), ('PILOT_HOME', 'pilot-home'), ('TMPDIR', 'tmp'),
                    ('W5_ARTIFACT_ROOT', 'scenes'), ('W6_ARTIFACT_ROOT', 'scenes')]:
                    env[key] = str(directory / target)
                    Path(env[key]).mkdir(exist_ok=True)
                short = None
                if os.environ.get('W5_AO_AGENTLOOP_ONLY'):
                    short = Path('/tmp') / ('w5ao-' + str(os.getpid()) + '-' + name)
                    os.symlink(directory / 'scenes', short)
                    env['W5_ARTIFACT_ROOT'] = str(short)
                argv = ['/usr/bin/caffeinate', '-i', NODE, *tail]
                started, monotonic = time.time(), time.monotonic()
                run = subprocess.run(argv, cwd=candidate, env=env, capture_output=True, text=True, timeout=60)
                if short:
                    short.unlink()
                (directory / 'stdout.log').write_text(run.stdout)
                (directory / 'stderr.log').write_text(run.stderr)
                counts = {key: int(match.group(1)) if (match := re.search(r'^# ' + key + r' (\d+)$', run.stdout, re.M)) else 0
                    for key in ['pass', 'fail', 'cancelled', 'skipped']}
                results.append({'variant': variant, 'id': name, 'exit': run.returncode, 'expectedExit': expected_exit,
                    'counts': counts, 'expectedOutcome': run.returncode == expected_exit and counts['cancelled'] == counts['skipped'] == 0,
                    'availableBytes': available, 'argv': argv, 'env': env, 'startedEpoch': started, 'seconds': time.monotonic() - monotonic})
                save('progress.json', results)
                print(json.dumps({key: results[-1][key] for key in ['variant', 'id', 'exit', 'counts', 'expectedOutcome']}), flush=True)
                if name == 'types' and run.returncode:
                    break
            verified[variant + 'After'] = s.verify(archive, candidate)
            shutil.rmtree(seed)
            shutil.rmtree(candidate)
            if results[-1]['id'] == 'types' and results[-1]['exit']:
                break
    except Exception as error:
        failure = repr(error)
        raise
    finally:
        save('receipt.json', {'base': COMMIT, 'captures': captures, 'verified': verified, 'results': results,
            'failure': failure, 'allExpectedOutcomes': bool(results) and not failure and all(row['expectedOutcome'] for row in results),
            'authorRepairPendingIndependentReview': True, 'providerRequests': 0, 'crossChatMessages': 0,
            'wholeClausePass': False, 'parentAcceptance': 0, 'globalCounts': '67/1096 unchanged', 'windows': 'USER_EXCLUDED_NOT_TESTED'})
        os.close(fd)
        (OUT.parent / 'w5-owner-lazy-review.lock').unlink()


if __name__ == '__main__':
    main()
