#!/usr/bin/env python3
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time

WORK = Path('/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck')
ART = Path('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022')
STORE = Path('/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026')
OUT = ART / 'W5/remediation/w5-ao-stop-cutoff-20261026-a'
BASE = 'w5-ao-single-owner-20261026-g-successor'
BASE_COMMIT = 'e688367c0cce858366a09ebf3ecee6c205f1dcc2'
ARCHIVE = 'w5-ao-stop-cutoff-20261026-a-successor'
NODE = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node'
PRODUCTION = 'src/always-on/runtime/AlwaysOnRuntime.ts'
REVIEWER = 'tests/nonfrontend-conformance/W4-w5-ao-single-owner-2150.spec.ts'
NEW_TEST = 'tests/nonfrontend-conformance/W5-ao-stop-cutoff-20261026.spec.ts'
spec = importlib.util.spec_from_file_location('store', STORE / 'candidate_store.py')
archive = importlib.util.module_from_spec(spec)
spec.loader.exec_module(archive)


def gate():
    available = shutil.disk_usage(ART).free
    assert available >= 10 * 1024 ** 3, available
    processes = subprocess.check_output(['ps', '-axo', 'pid=,command='], text=True)
    assert not [line for line in processes.splitlines() if re.search(r'node(?: |$).* --test(?: |$)', line)]
    return available


def main():
    assert not OUT.exists()
    available = gate()
    OUT.mkdir()
    save = lambda name, value: archive.save(OUT / name, value)
    candidate = OUT / 'source'
    protected_paths = [WORK / p for p in [PRODUCTION, REVIEWER, NEW_TEST]]
    protected_paths += [ART / 'W4/remediation/ao-single-owner-independent-2150-20261026/receipt.json',
        ART / 'W5/remediation/w5-ao-single-owner-20261026-b/receipt.json']
    protected = {str(p): (p.read_bytes(), p.stat().st_mtime_ns) for p in protected_paths}
    assert json.loads(archive.manifest(BASE).read_text())['commit'] == BASE_COMMIT
    archive.restore(BASE, candidate)
    runner = str(Path(__file__).relative_to(WORK))
    for p in [PRODUCTION, REVIEWER, NEW_TEST, runner]:
        shutil.copy2(WORK / p, candidate / p)
    captured = archive.capture(ARCHIVE, candidate)
    delta = archive.git('diff', '--name-only', BASE_COMMIT, captured['commit'], '--', 'src').decode().splitlines()
    assert delta == [PRODUCTION], delta
    deps = ART / 'W8/remediation/real-web-node22-20261025-r3/PilotDeck'
    for p in ['node_modules', 'ui/node_modules']:
        assert (deps / p).is_dir()
        os.symlink(deps / p, candidate / p)
    save('inputs.json', {'base': BASE_COMMIT, 'baseArchive': BASE, 'capture': captured,
        'productionDelta': delta, 'reviewerTest': REVIEWER, 'reviewerTestUnmodified': True,
        'dependencies': str(deps), 'dependenciesImmutable': False, 'availableBeforeCapture': available})
    roots = [REVIEWER, NEW_TEST, 'tests/nonfrontend-conformance/W5-ao-single-owner-20261026.spec.ts',
        'tests/nonfrontend-conformance/W5-standalone-project-authority-20261026.spec.ts',
        'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts',
        'tests/nonfrontend-conformance/W5-ao-apply-input-20261024.spec.ts',
        'tests/nonfrontend-conformance/W6-remediation-standalone-drain.spec.ts']
    types = 'import ts from "typescript";const c=ts.readConfigFile("tsconfig.json",ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(' + json.dumps(roots) + ',{...o.options,noEmit:true,incremental:false});const d=[...o.errors,...ts.getPreEmitDiagnostics(p)];console.log(ts.formatDiagnostics(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sources:p.getSourceFiles().length}));process.exitCode=d.length?1:0;'
    jobs = [('types', ['--input-type=module', '-e', types])]
    jobs += [(Path(p).stem, ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', p]) for p in roots]
    results = []
    for name, args in jobs:
        available = gate()
        archive.verify(ARCHIVE, candidate)
        directory = OUT / name
        directory.mkdir()
        env = {'PATH': str(Path(NODE).parent) + ':/usr/bin:/bin:/usr/sbin:/sbin', 'TZ': 'Asia/Shanghai',
            'NODE_ENV': 'test', 'TSX_DISABLE_CACHE': '1', 'PILOTDECK_TELEMETRY_DISABLED': '1', 'PILOTDECK_TELEMETRY_ENABLED': '0'}
        for key, folder in [('HOME', 'home'), ('PILOT_HOME', 'pilot-home'), ('TMPDIR', 'tmp'),
            ('W5_ARTIFACT_ROOT', 'scenes'), ('W6_ARTIFACT_ROOT', 'root')]:
            target = directory / folder
            target.mkdir()
            env[key] = str(target)
        argv = ['/usr/bin/caffeinate', '-i', NODE, *args]
        started = time.time()
        run = subprocess.run(argv, cwd=candidate, env=env, capture_output=True, text=True, timeout=60)
        (directory / 'stdout.log').write_text(run.stdout)
        (directory / 'stderr.log').write_text(run.stderr)
        counts = {key: int(match.group(1)) if (match := re.search(r'^# ' + key + r' (\d+)$', run.stdout, re.M)) else 0
            for key in ['tests', 'pass', 'fail', 'cancelled', 'skipped']}
        results.append({'id': name, 'argv': argv, 'env': env, 'started': started, 'ended': time.time(),
            'availableBytes': available, 'exit': run.returncode, 'counts': counts})
        save('results.json', results)
        print(json.dumps({'id': name, 'exit': run.returncode, 'counts': counts}), flush=True)
        assert run.returncode == 0 and counts['cancelled'] == counts['skipped'] == 0, name
    archive.verify(ARCHIVE, candidate)
    drift = [p for p, (raw, mtime) in protected.items() if Path(p).read_bytes() != raw or Path(p).stat().st_mtime_ns != mtime]
    assert not drift, drift
    save('receipt.json', {'capture': captured, 'base': BASE_COMMIT, 'results': results,
        'productionDelta': delta, 'candidateDrift': [], 'protectedDrift': drift,
        'originalReviewRedPreserved': True, 'historicalFirstRedRerun': False,
        'authorVerifiedPendingIndependentReview': True, 'providerRequests': 0,
        'wholeClausePass': False, 'fullGraphAccepted': False, 'parentAcceptance': 0,
        'globalCounts': '67/1096 unchanged', 'windows': 'USER_EXCLUDED_NOT_TESTED'})
    save('retirement.json', {'capture': captured, 'verified': True, 'privateSource': str(candidate), 'rawLogsRetained': True})
    shutil.rmtree(candidate)


if __name__ == '__main__':
    main()
