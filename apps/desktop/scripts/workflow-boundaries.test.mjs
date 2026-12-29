import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { classifyCiChanges } from './classify-ci-changes.mjs';

const { parse } = createRequire(new URL('../../../package.json', import.meta.url))('yaml');
const workflow = name => parse(readFileSync(new URL(`../../../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));

test('OBS PR validation is limited to OBS code and workflow changes', () => {
  const obs = workflow('release-to-obs');
  assert.deepEqual(obs.on.pull_request.paths, ['.github/scripts/*obs*.py', '.github/workflows/*obs*.yml']);
  assert.ok(obs.jobs.tests.steps.some(step => step.run?.includes("test_*obs*.py")));
  assert.equal(obs.jobs.tests.environment, undefined);
});

test('application PR suites honor selected boundaries while main and manual runs retain coverage', () => {
  const desktop = workflow('desktop-smoke');
  const web = workflow('web-regression');
  const evaluate = (job, event, outputs) => runInNewContext(job.if, { github: { event_name: event }, needs: { changes: { outputs } } });
  for (const [job, scope] of [[desktop.jobs['checkpoint-regression'], 'checkpoints'], [desktop.jobs['static-checks'], 'checks'],
    [desktop.jobs.assets, 'packaging'], [desktop.jobs.windows, 'windows'], [desktop.jobs.macos, 'macos'], [desktop.jobs.linux, 'linux']]) {
    if (job.uses?.match(/desktop-package-(linux|macos|windows)\.yml$/)) assert.deepEqual(job.needs, ['changes', 'assets']);
    else assert.equal(job.needs, 'changes');
    assert.equal(evaluate(job, 'pull_request', { [scope]: 'false' }), false);
    assert.equal(evaluate(job, 'pull_request', { [scope]: 'true' }), true);
    assert.equal(evaluate(job, 'workflow_dispatch', {}), true);
  }
  for (const [job, scope] of [[web.jobs.web, 'web'], [web.jobs.docker, 'docker']]) {
    assert.equal(job.needs, 'changes');
    assert.equal(evaluate(job, 'pull_request', { [scope]: 'false' }), false);
    assert.equal(evaluate(job, 'pull_request', { [scope]: 'true' }), true);
    assert.equal(evaluate(job, 'push', {}), true);
  }
  assert.equal(web.jobs.web['runs-on'], 'ubuntu-24.04');
  assert.deepEqual(web.on.push.branches, ['main']);
  assert.equal(web.concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
  for (const step of web.jobs.web.steps.filter(step => step.run?.includes('exec playwright'))) {
    assert.equal(evaluate(step, 'pull_request', { browser: 'false' }), false);
    assert.equal(evaluate(step, 'pull_request', { browser: 'true' }), true);
    assert.equal(evaluate(step, 'push', {}), true);
  }
});

test('one Docker build retains cached image construction and isolated runtime verification', () => {
  assert.equal(existsSync(new URL('../../../.github/workflows/docker-build.yml', import.meta.url)), false);
  const steps = workflow('web-regression').jobs.docker.steps;
  const build = steps.find(step => step.uses?.startsWith('docker/build-push-action@'));
  assert.equal(build.with.push, false);
  assert.equal(build.with.load, true);
  assert.match(build.with['cache-from'], /type=gha/);
  assert.match(build.with['cache-to'], /type=gha/);
  assert.ok(steps.some(step => step.run?.includes("import './ui/server/runtimeBootstrap.js'")));
});

test('OBS publication follows the exact completed release and retains manual repair', () => {
  const release = workflow('release');
  const sync = release.jobs['sync-obs'];
  assert.equal(sync.needs, 'release');
  assert.equal(sync.uses, './.github/workflows/release-to-obs.yml');
  assert.equal(sync.with.release_tag, '${{ needs.release.outputs.release_tag }}');
  assert.equal(release.jobs.release.outputs.release_tag, '${{ steps.metadata.outputs.release_tag }}');
  const obs = workflow('release-to-obs');
  assert.equal(obs.on.workflow_call.inputs.release_tag.required, true);
  assert.ok(Object.hasOwn(obs.on, 'workflow_dispatch'));
  assert.equal(obs.concurrency['cancel-in-progress'], false);
  const condition = obs.jobs.sync.if;
  const evaluate = context => runInNewContext(condition, context);
  const upstream = { repository: 'OpenBMB/PilotDeck', ref: 'refs/heads/main', event_name: 'schedule' };
  assert.equal(evaluate({ github: upstream, inputs: { release_tag: 'v2026.10.29' }, vars: {} }), true);
  assert.equal(evaluate({ github: upstream, inputs: { release_tag: '' }, vars: {} }), false);
  assert.equal(evaluate({ github: { ...upstream, ref: 'refs/pull/1/merge', event_name: 'pull_request' }, inputs: { release_tag: '' }, vars: {} }), false);
  assert.equal(evaluate({ github: { ...upstream, repository: 'fork/PilotDeck' }, inputs: { release_tag: 'v2026.10.29' }, vars: {} }), false);
  const steps = obs.jobs.sync.steps;
  const verify = steps.findIndex(s => s.run?.includes('verify-release-assets.mjs'));
  const publish = steps.findIndex(s => s.run?.includes('release_to_obs.py'));
  assert.ok(verify >= 0 && publish > verify);
  assert.match(steps[verify].run, /--allow-legacy/);
  assert.ok(steps.some(s => s.run?.includes('releases/tags/$RELEASE_TAG')));
});

test('Linux manual acceptance selects native ARM64 while shared builds default to both architectures', () => {
  const linux = workflow('desktop-package-linux');
  const manual = workflow('desktop-linux');
  assert.equal(manual.on.workflow_dispatch.inputs.architecture.default, 'arm64');
  assert.deepEqual(manual.on.workflow_dispatch.inputs.architecture.options, ['arm64', 'x64', 'all']);
  assert.equal(linux.on.workflow_call.inputs.architecture.default, 'all');
  const evaluate = (expression, context) => JSON.parse(JSON.stringify(runInNewContext(
    expression.slice(3, -2), { fromJSON: JSON.parse, ...context },
  )));
  assert.equal(linux.jobs.rpm, undefined);
  const job = linux.jobs.deb;
  for (const [architecture, expected] of [['arm64', ['arm64']], ['x64', ['x64']], ['all', ['x64', 'arm64']], [undefined, ['x64', 'arm64']]]) {
    assert.deepEqual(evaluate(job.strategy.matrix.arch, { inputs: { architecture } }), expected);
  }
  assert.equal(evaluate(job['runs-on'], { matrix: { arch: 'arm64' } }), 'ubuntu-22.04-arm');
  assert.equal(evaluate(job['runs-on'], { matrix: { arch: 'x64' } }), 'ubuntu-22.04');
  assert.ok(job.steps.some(step => step.run?.includes('run-linux-display-smoke.sh x11')));
  assert.ok(job.steps.some(step => step.run?.includes('run-linux-display-smoke.sh wayland')));
  assert.ok(job.steps.some(step => step.run?.includes('run-linux-chrome-smoke.sh x11')));
  assert.ok(job.steps.some(step => step.run?.includes('run-linux-chrome-smoke.sh wayland')));
  const build = job.steps.find(step => step.run?.includes('build-linux-deb.sh'));
  assert.match(build.run, /debian:bullseye-slim/);
  const script = readFileSync(new URL('./build-linux-deb.sh', import.meta.url), 'utf8');
  assert.match(script, /archive\.debian\.org\/debian-security bullseye-security[\s\S]*APT::Update::Error-Mode=any update/);
  assert.doesNotMatch(script, /--allow-unauthenticated|trusted=yes|Check-Valid-Until=false/i);
  for (const check of ['verify-linux-abi.mjs', 'verify-linux-package.cjs', 'verify-python-runtime.cjs', 'run-linux-display-smoke.sh x11']) {
    assert.ok(script.includes(check), check);
  }
});

test('desktop packaging commands match the supported installer targets', () => {
  const { scripts, build } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(build.linux.target, ['deb']);
  assert.ok(build.deb.depends.includes('libc6 (>= 2.31)'));
  assert.equal(build.rpm, undefined);
  assert.deepEqual(Object.keys(scripts).filter(key => key.startsWith('dist:linux:')).sort(), ['dist:linux:arm64', 'dist:linux:x64']);
  assert.equal(scripts['dist:mac:x64'], undefined);
  assert.equal(scripts['dist:win:arm64'], undefined);
  assert.match(scripts['dist:win:x64'], /--win --x64/);
  assert.match(scripts['dist:mac:arm64'], /--mac --arm64/);
});

test('desktop acceptance loads Pico from the archive produced by each platform', () => {
  for (const job of [workflow('desktop-package-macos').jobs.macos, workflow('desktop-package-windows').jobs.build]) {
    const verify = job.steps.findIndex(step => step.run?.includes('verify-companion.cjs'));
    const pack = job.steps.findIndex(step => step.run?.includes('verify-updater.cjs'));
    assert.ok(pack >= 0 && verify > pack);
    assert.match(job.steps[verify].run, /verify-companion\.cjs .*app\.asar/);
    assert.ok(!job.steps[verify]['continue-on-error']);
  }
  const deb = workflow('desktop-package-linux').jobs.deb;
  assert.ok(deb.steps.some(step => step.run?.includes('run-linux-badge-smoke.sh')));
  const display = readFileSync(new URL('./run-linux-badge-smoke.sh', import.meta.url), 'utf8');
  assert.match(display, /verify-desktop-lifecycle\.cjs" notification-badge/);
  assert.match(display, /verify-companion\.cjs" \/opt\/PilotDeck\/resources\/app\.asar/);
});

test('shared native builds cannot select arbitrary source or request release write access', () => {
  for (const platform of ['linux', 'macos', 'windows']) {
    const data = workflow(`desktop-package-${platform}`);
    assert.equal(data.permissions.contents, 'read');
    assert.equal(data.on.workflow_call.inputs.source_sha, undefined);
    for (const job of Object.values(data.jobs)) {
      for (const step of job.steps ?? []) {
        if (step.uses?.startsWith('actions/checkout@')) {
          assert.equal(step.with.ref, '${{ github.sha }}');
          assert.equal(step.with['persist-credentials'], false);
        }
      }
    }
  }
});

test('SSH regression gates cover desktop clients and both packaged Linux Worker architectures', () => {
  const clients = workflow('desktop-smoke').jobs['checkpoint-regression'];
  assert.deepEqual(clients.strategy.matrix.os, ['macos-latest', 'windows-latest', 'ubuntu-latest']);
  assert.ok(clients.steps.some(step => step.run === 'pnpm run test:remote'));
  const worker = workflow('remote-worker').jobs.worker;
  assert.deepEqual(worker.strategy.matrix.include.map(target => target.arch), ['x64', 'arm64']);
  const integration = worker.steps.find(step => step.run?.includes('pnpm run test:remote-worker'));
  assert.match(integration.env.PILOTDECK_TEST_WORKER_BINARY, /resources\/remote-worker\/pilotdeck-worker-linux-/);
  assert.equal(worker.strategy['fail-fast'], false);
  const { scripts } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url)));
  const command = scripts['test:remote-worker'];
  assert.match(command, /--import \.\/tests\/runtime\/require-worker\.mjs/);
  // A nested --test process inherits the parent runner's recursion guard.
  const env = { ...process.env, PILOTDECK_TEST_WORKER_BINARY: 'tests/runtime/nonexistent-worker' };
  delete env.NODE_TEST_CONTEXT;
  const missing = spawnSync(process.execPath, command.split(' ').slice(1), {
    cwd: new URL('../../../', import.meta.url), encoding: 'utf8',
    env, timeout: 15000,
  });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stdout + missing.stderr, /Worker is missing or not executable/);
});

test('only main saves Python archives and PRs restore the same verified inputs', () => {
  for (const job of [workflow('desktop-package-macos').jobs.macos, workflow('desktop-package-windows').jobs.build]) {
    const selected = ref => job.steps.filter(step => step.with?.path?.endsWith('/python-archives')
      && (!step.if || runInNewContext(step.if, { github: { ref } })));
    const main = selected('refs/heads/main');
    const pr = selected('refs/pull/123/merge');
    assert.deepEqual(pr.map(step => step.uses), ['actions/cache/restore@v6']);
    assert.deepEqual(main.map(step => step.uses), ['actions/cache@v6']);
    assert.deepEqual(pr[0].with, main[0].with);
    const build = job.steps.find(step => step.env?.PILOTDECK_PYTHON_ARCHIVE_CACHE);
    assert.equal(build.env.PILOTDECK_PYTHON_ARCHIVE_CACHE, pr[0].with.path);
    assert.ok(job.steps.indexOf(pr[0]) < job.steps.indexOf(build));
  }
});

test('PR checks do not inherit signing secrets or enable production signing', () => {
  const pr = workflow('desktop-smoke');
  assert.equal(pr.permissions.contents, 'read');
  for (const job of Object.values(pr.jobs)) {
    assert.equal(job.secrets, undefined);
    assert.notEqual(job.with?.require_macos_signing, true);
    assert.equal(job.with?.require_windows_signing ?? false, false);
  }
  const mac = workflow('desktop-package-macos');
  const windows = workflow('desktop-package-windows');
  assert.equal(windows.on.workflow_call.inputs.require_windows_signing.default, false);
  assert.equal(mac.on.workflow_call.inputs.require_macos_signing.default, false);
  for (const name of ['Import Developer ID certificate', 'Verify production macOS identity and notarization',
    'Prepare architecture-specific macOS update feed', 'Upload macOS installer']) {
    assert.equal(mac.jobs.macos.steps.find(step => step.name === name).if, '${{ inputs.require_macos_signing }}', name);
  }
});

test('only the final release job can publish after all platform checks succeed', () => {
  const release = workflow('release');
  assert.equal(release.permissions.contents, 'read');
  assert.equal(release.jobs.macos.with.require_macos_signing, true);
  assert.equal(release.jobs.windows.with.require_windows_signing, true);
  for (const [name, job] of Object.entries(release.jobs)) {
    assert.equal(job.permissions?.contents === 'write', name === 'release');
  }
  assert.deepEqual(release.jobs.release.needs, ['detect', 'linux', 'macos', 'windows']);
  const steps = release.jobs.release.steps;
  const verification = steps.findIndex(step => step.run?.includes('verify-release-assets.mjs'));
  const publication = steps.findIndex(step => step.run?.includes('gh release create'));
  assert.ok(verification >= 0 && publication > verification);
  assert.doesNotMatch(steps[verification].run, /--allow-legacy/);
});

test('signed and unsigned Windows builds wait for the unsigned isolated NSIS fixture', () => {
  const build = workflow('desktop-package-windows').jobs.build;
  const index = build.steps.findIndex(step => step.run?.includes('verify-installer-e2e.cjs'));
  assert.ok(index >= 0);
  const fixture = build.steps[index];
  assert.equal(fixture.if, undefined);
  assert.equal(fixture['continue-on-error'], undefined);
  assert.equal(build.env.PILOTDECK_WINDOWS_SIGNING, 'off');
  assert.match(fixture.run, /Process\]::Start[\s\S]+run build:runtime[\s\S]+finally [\s\S]+WaitForExit\(\)/);
  assert.match(fixture.run, /if \(\$fixture.ExitCode -ne 0\) \{ throw/);
  for (const prefix of ['Build signed Windows', 'Build Windows ${{ matrix.arch }}']) {
    assert.ok(build.steps.findIndex(step => step.name?.startsWith(prefix)) > index);
  }
});

test('Windows release signing failures block artifact upload and publication', () => {
  const windows = workflow('desktop-package-windows').jobs.build;
  const evaluate = (expression, required) => runInNewContext(expression.slice(3, -2), { inputs: { require_windows_signing: required } });
  assert.equal(evaluate(windows.environment, true), 'windows-signing');
  assert.equal(evaluate(windows.environment, false), '');
  const steps = windows.steps;
  const signed = steps.findIndex(step => step.name === 'Build signed Windows ${{ matrix.arch }} installer');
  const unsigned = steps.find(step => step.name === 'Build Windows ${{ matrix.arch }} installer');
  const upload = steps.findIndex(step => step.name === 'Upload Windows installer');
  assert.ok(signed >= 0 && upload > signed);
  assert.equal(evaluate(steps[signed].if, true), true);
  assert.equal(evaluate(steps[signed].if, false), false);
  assert.equal(evaluate(unsigned.if, true), false);
  assert.equal(evaluate(unsigned.if, false), true);
  assert.equal(steps[signed].env.PILOTDECK_WINDOWS_SIGNING, 'required');
  assert.match(steps[signed].run, /windows-signing\.cjs verify/);
  assert.match(steps[signed].run, /throw 'Windows signature verification failed\.'/);
  assert.notEqual(windows['continue-on-error'], true);
  assert.notEqual(steps[signed]['continue-on-error'], true);
  assert.equal(steps[upload].if, undefined); // Implicit success(), never always().
  const release = workflow('release').jobs.release;
  assert.match(release.if, /needs\.windows\.result == 'success'/);
});

test('Windows and macOS publish blockmaps and run real differential qualification', () => {
  for (const platform of ['windows', 'macos']) {
    const data = workflow(`desktop-package-${platform}`);
    const steps = Object.values(data.jobs).flatMap(job => job.steps ?? []);
    assert.ok(steps.some(step => step.run?.includes('verify-differential-update.cjs')));
    const uploads = steps.filter(step => step.uses?.startsWith('actions/upload-artifact@'));
    assert.ok(uploads.some(step => step.with.path.includes(platform === 'windows' ? '.exe.blockmap' : '.zip.blockmap')));
  }
  const createManifest = workflow('release').jobs.release.steps.find(step => step.name === 'Create release manifest and checksums');
  assert.equal(createManifest.env.PILOTDECK_DIFFERENTIAL_UPDATES, '${{ vars.PILOTDECK_DIFFERENTIAL_UPDATES }}');
});

test('each cross-platform build shares its own verified renderer and two Linux workers', () => {
  const shared = workflow('desktop-assets');
  assert.equal(shared.permissions.contents, 'read');
  assert.equal(shared.jobs.worker.uses, './.github/workflows/remote-worker.yml');
  assert.equal(shared.jobs.worker.with['artifact-prefix'], 'desktop-remote-worker');
  const steps = shared.jobs.renderer.steps;
  const build = steps.findIndex(step => step.run?.includes('pilotdeck-ui run build'));
  const check = steps.findIndex(step => step.run?.includes('check-ui-build-graph.mjs'));
  const upload = steps.findIndex(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.ok(steps.findIndex(step => step.id === 'metadata') >= 0 && build > 0 && check > build && upload > check);
  assert.equal(steps[build].env.VITE_PILOTDECK_DESKTOP_BUILD, '${{ steps.metadata.outputs.version }}');
  assert.equal(steps[upload].with.name, 'desktop-renderer-${{ github.sha }}-${{ steps.metadata.outputs.version }}');
  assert.equal(steps[upload].with['include-hidden-files'], true);
  for (const name of ['release', 'desktop-build', 'desktop-smoke']) {
    const { jobs } = workflow(name);
    assert.equal(jobs.assets.uses, './.github/workflows/desktop-assets.yml');
    assert.equal(jobs.assets.secrets, undefined);
    for (const platform of ['macos', 'windows', 'linux']) {
      const job = jobs[platform];
      assert.ok([job.needs].flat().includes('assets'));
      if (name !== 'desktop-smoke') assert.equal(job.if, jobs.assets.if);
      assert.equal(job.uses, `./.github/workflows/desktop-package-${platform}.yml`);
      assert.equal(job.with.release_date, '${{ needs.assets.outputs.release_date }}');
      assert.equal(job.with.revision, jobs.assets.with?.revision);
    }
  }
  for (const platform of ['macos', 'windows', 'linux']) {
    const { jobs, on } = workflow(`desktop-package-${platform}`);
    assert.equal(on.workflow_dispatch, undefined);
    assert.equal(on.workflow_call.inputs.shared_assets, undefined);
    assert.equal(jobs['remote-worker'], undefined);
    const manual = workflow(`desktop-${platform}`);
    assert.equal(manual.jobs.assets.uses, './.github/workflows/desktop-assets.yml');
    assert.equal(manual.jobs.assets.secrets, undefined);
    assert.equal(manual.jobs.package.needs, 'assets');
    assert.equal(manual.jobs.package.uses, `./.github/workflows/desktop-package-${platform}.yml`);
    assert.equal(manual.jobs.package.with.release_date, '${{ needs.assets.outputs.release_date }}');
    assert.equal(manual.jobs.package.with.revision, manual.jobs.assets.with?.revision);
    if (platform === 'linux') assert.equal(manual.jobs.package.with.architecture, '${{ inputs.architecture }}');
    else assert.equal(manual.jobs.package.with[`require_${platform}_signing`], '${{ inputs.require_' + platform + '_signing }}');
    for (const job of Object.values(jobs)) {
      assert.equal(job.needs, undefined);
      assert.equal(job.if, undefined);
      const downloads = job.steps.filter(step => step.uses?.startsWith('actions/download-artifact@'));
      assert.equal(downloads.find(step => step.with.path === 'resources/remote-worker').with.name, 'desktop-remote-worker');
      const renderer = downloads.find(step => step.with.path === 'ui/dist');
      assert.equal(renderer.if, undefined);
      assert.equal(renderer.with.name, steps[upload].with.name);
      assert.equal(renderer.with['run-id'], undefined);
      assert.ok(job.steps.indexOf(renderer) > job.steps.findIndex(step => step.id === 'metadata'));
      assert.equal(job.env.PILOTDECK_DESKTOP_PREBUILT_UI, 'true');
      const installer = job.steps.find(step => step.with?.name?.startsWith('pilotdeck-desktop-'));
      assert.equal(installer.with['compression-level'], 0);
      assert.equal(installer.with['if-no-files-found'], 'error');
    }
  }
});

test('PR routing runs exactly the selected platform jobs and their shared prerequisites', () => {
  const { jobs } = workflow('desktop-smoke');
  for (const [files, expected] of [
    [['apps/desktop/scripts/notifications.test.mjs'], []],
    [['apps/desktop/resources/installer.nsh'], ['windows']],
    [['apps/desktop/scripts/verify-linux-abi.mjs', 'apps/desktop/scripts/macos-signing/codesign'], ['linux', 'macos']],
    [['apps/desktop/scripts/verify-differential-update.cjs'], ['macos', 'windows']],
    [['apps/desktop/scripts/after-pack.cjs'], ['linux', 'macos', 'windows']],
  ]) {
    const outputs = Object.fromEntries(Object.entries(classifyCiChanges(files)).map(([key, value]) => [key, String(value)]));
    const enabled = key => runInNewContext(jobs[key].if, { github: { event_name: 'pull_request' }, needs: { changes: { outputs } } });
    assert.equal(enabled('static-checks'), true);
    assert.equal(enabled('assets'), expected.length > 0);
    assert.deepEqual(['linux', 'macos', 'windows'].filter(enabled), expected);
  }
});

test('one full Windows fault suite plus native updater tests on every signed target', () => {
  const windows = workflow('desktop-package-windows').jobs.build;
  const mac = workflow('desktop-package-macos').jobs.macos;
  const differential = job => job.steps.find(step => step.run?.includes('verify-differential-update.cjs'));
  for (const [job, arch] of [[windows, 'x64'], [mac, 'arm64']]) {
    assert.deepEqual(job.strategy.matrix.include.map(row => row.arch), [arch]);
    assert.equal(differential(job).if, undefined);
  }
  const permissions = mac.steps.find(step => step.run?.includes('macComputerUsePermissions.test.js'));
  const transport = windows.steps.find(step => step.run?.includes('verify-update-download.cjs'));
  assert.equal(permissions.if, undefined);
  assert.equal(transport.if, undefined);
  assert.match(differential(windows).run, /--suite=windows(?:\s|$)/);
  assert.match(differential(mac).run, /--suite=macos/);
  assert.ok(mac.steps.some(step => step.run?.includes('macos-signing:$PATH')));
  assert.ok(mac.steps.some(step => step.run?.includes('codesign --verify --deep --strict')));
});
