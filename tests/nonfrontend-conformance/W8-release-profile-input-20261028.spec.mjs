import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {parse, stringify} from 'yaml';
import {SAFE_NATIVE_FRONTEND_PROFILE, resolveFrontendProfile} from '../../scripts/frontend-profile.mjs';

test('W8 original release detector must include default Desktop frontend profile input', () => {
  const artifact = process.env.W8_ARTIFACT_ROOT;
  const root = path.join(artifact, 'release-profile-git');
  fs.mkdirSync(root);
  const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8',
    env: {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null'}}).trim();
  git('init', '--quiet'); git('config', 'user.name', 'W8 Local Fixture');
  git('config', 'user.email', 'w8-local@example.invalid'); git('config', 'commit.gpgSign', 'false');
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  const profileRelative = path.relative(repo, SAFE_NATIVE_FRONTEND_PROFILE);
  assert.equal(profileRelative, 'products/pilotdeck-staffdeck-sop/profiles/native.yaml');
  const sourceProfile = fs.readFileSync(SAFE_NATIVE_FRONTEND_PROFILE, 'utf8');
  const profile = parse(sourceProfile);
  assert(profile.modules);
  assert.equal(resolveFrontendProfile({frontendProfile: '', configPath: ''}).source, 'safe-native-default');
  const target = path.join(root, profileRelative);
  fs.mkdirSync(path.dirname(target), {recursive: true}); fs.writeFileSync(target, sourceProfile);
  git('add', '--', profileRelative); git('commit', '--quiet', '-m', 'Local baseline frontend composition');
  const baseline = git('rev-parse', 'HEAD'); git('tag', 'v2026.10.27');
  // Toggle one selected module in the real build profile, without invoking its generator.
  profile.modules.knowledge = {...profile.modules.knowledge, enabled: !profile.modules.knowledge?.enabled};
  fs.writeFileSync(target, stringify(profile));
  git('add', '--', profileRelative); git('commit', '--quiet', '-m', 'Local frontend composition input changed');
  const current = git('rev-parse', 'HEAD');
  const outputFile = path.join(artifact, 'release-profile-github-output.txt');
  const script = fileURLToPath(new URL('../../apps/desktop/scripts/detect-release.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], {cwd: root, encoding: 'utf8',
    env: {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
      PILOTDECK_RELEASE_DATE: '2026-10-28', FORCE_RELEASE: 'false', REQUESTED_REVISION: '', GITHUB_OUTPUT: outputFile}});
  fs.writeFileSync(path.join(artifact, 'release-profile-detector.stdout.log'), result.stdout ?? '');
  fs.writeFileSync(path.join(artifact, 'release-profile-detector.stderr.log'), result.stderr ?? '');
  assert.equal(result.status, 0, result.stderr); assert.equal(result.signal, null);
  const output = Object.fromEntries(fs.readFileSync(outputFile, 'utf8').trim().split('\n').map(line => line.split('=')));
  const changed = git('diff', '--name-only', baseline, current).split('\n');
  assert.deepEqual(changed, [profileRelative]); assert.equal(output.source_sha, current);
  fs.writeFileSync(path.join(artifact, 'release-profile-input.json'), JSON.stringify({baseline, current, changed,
    selectedDefaultProfile: SAFE_NATIVE_FRONTEND_PROFILE, moduleChanged: 'knowledge.enabled',
    detector: {status: result.status, signal: result.signal, output}, expected: {should_build: 'true'},
    scope: 'Temporary local Git repository, original detector and release-version helper. No real repository commits/tags, workflow, build or publication.'}, null, 2));
  assert.equal(output.should_build, 'true', 'Changed default frontend build input must trigger release detection');
});
