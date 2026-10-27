import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';

async function execute(values, mounted, { failGeneration = false, publication } = {}) {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'entrypoint-config-'));
  const home = path.join(root, 'home'); const bin = path.join(root, 'bin');
  await mkdir(home); await mkdir(bin);
  if (mounted !== undefined) await writeFile(path.join(home, 'pilotdeck.yaml'), mounted);
  await writeFile(path.join(home, 'server-token'), 'fixture stale token');
  if (failGeneration) await writeFile(path.join(bin, 'cat'), '#!/bin/bash\nIFS= read -r line\nprintf "%s\\n" "$line"\nexit 1\n', { mode: 0o700 });
  if (publication) await writeFile(path.join(bin, 'ln'), publication === 'winner'
    ? '#!/bin/bash\nprintf "schemaVersion: 1\\nagent:\\n  model: concurrent/authority\\n" > "$2"\nexec /bin/ln "$@"\n'
    : '#!/bin/bash\nexit 1\n', { mode: 0o700 });
  const shim = path.join(bin, 'node');
  await writeFile(shim, `#!${process.execPath}\nconst {spawnSync}=require('node:child_process');if(process.argv[2]==='ui/server/webRuntimeSupervisor.js'){process.stdout.write('W6_LAUNCH '+JSON.stringify({args:process.argv.slice(2),cwd:process.cwd(),proxy:process.env.https_proxy,gateway:process.env.PILOTDECK_GATEWAY_URL})+'\\n');}else{const result=spawnSync(${JSON.stringify(process.execPath)},process.argv.slice(2),{stdio:'inherit'});process.exitCode=result.status??1;}\n`, { mode: 0o700 });
  const env = { PATH: `${bin}:${process.env.PATH}`, HOME: home, PILOT_HOME: home, W6_ENTRYPOINT_APP: root,
    PILOTDECK_API_KEY: 'fixture-key', ...values };
  const result = spawnSync('bash', ['-c', 'cd() { if [ "$1" = /app ]; then builtin cd "$W6_ENTRYPOINT_APP"; else builtin cd "$@"; fi; }; source "$1"', 'fixture', path.resolve('docker-entrypoint.sh')], { env, encoding: 'utf8', timeout: 5000 });
  try {
    const file = path.join(home, 'pilotdeck.yaml');
    const text = existsSync(file) ? await readFile(file, 'utf8') : undefined;
    const launchLine = result.stdout.split('\n').find(line => line.startsWith('W6_LAUNCH '));
    return { ...result, text, launch: launchLine ? JSON.parse(launchLine.slice(10)) : undefined, tokenRetained: existsSync(path.join(home, 'server-token')), candidates: (await readdir(home)).filter(name => name.startsWith('.pilotdeck.yaml.')) };
  } finally { await rm(root, { recursive: true, force: true }); }
}

for (const cross of [false, true]) test(`Entrypoint ${cross ? 'cross' : 'same'} provider generated YAML preserves exact environment scalars`, async () => {
  const provider = 'true'; const modelId = 'model: [quoted] # value'; const lightProvider = cross ? 'null' : provider;
  const model = `${provider}/${modelId}`; const light = `${lightProvider}/false`;
  const key = 'first: value\nnext: false # literal'; const url = 'https://fixture.invalid/path#literal: part';
  const lightKey = 'null'; const lightUrl = 'https://light.invalid/#fragment';
  const result = await execute({ PILOTDECK_MODEL: model, PILOTDECK_LIGHT_MODEL: light, PILOTDECK_API_KEY: key, PILOTDECK_API_URL: url,
    PILOTDECK_LIGHT_API_KEY: lightKey, PILOTDECK_LIGHT_API_URL: lightUrl });
  assert.equal(result.status, 0, result.stderr); const config = parse(result.text);
  assert.equal(config.agent.model, model); assert.equal(config.router.scenarios.default, model); assert.deepEqual(config.router.fallback.default, [model]);
  assert.equal(config.router.tokenSaver.judge, light); assert.equal(config.router.tokenSaver.tiers.reasoning.model, model);
  assert.equal(config.model.providers[provider].apiKey, key); assert.equal(config.model.providers[provider].url, url);
  assert.equal(config.model.providers[provider].models[modelId].capabilities.maxOutputTokens, 32768);
  assert.equal(config.model.providers[lightProvider].models.false.capabilities.maxOutputTokens, 16384);
  if (cross) { assert.equal(config.model.providers[lightProvider].apiKey, lightKey); assert.equal(config.model.providers[lightProvider].url, lightUrl); }
  assert.deepEqual(result.launch.args, ['ui/server/webRuntimeSupervisor.js', 'start-built']); assert.equal(result.tokenRetained, false);
});

test('Entrypoint optional SOP YAML preserves exact endpoint path and ID scalars', async () => {
  const endpoint = 'https://fixture.invalid/#part: value'; const definitions = '/fixture/line\nsecond: literal'; const id = 'false';
  const result = await execute({ PILOTDECK_STAFFDECK_SOP_ENDPOINT: endpoint, PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH: definitions, PILOTDECK_STAFFDECK_SOP_DEFAULT_ID: id, PILOTDECK_STAFFDECK_SOP_TIMEOUT_MS: '1200' });
  assert.equal(result.status, 0, result.stderr); const config = parse(result.text);
  assert.equal(config.modules.sop.endpoint, endpoint); assert.equal(config.modules.sop.definitionsPath, definitions); assert.equal(config.modules.sop.defaultSopId, id); assert.equal(config.modules.sop.timeoutMs, 1200);
});

test('Entrypoint mounted modules remain authoritative while proxy and Gateway launch environment forward', async () => {
  const mounted = 'schemaVersion: 1\nmodules:\n  sop:\n    provider: fixture-owner\n';
  const result = await execute({ PILOTDECK_STAFFDECK_SOP_ENDPOINT: 'https://fixture.invalid', PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH: '/fixture', PILOTDECK_STAFFDECK_SOP_DEFAULT_ID: 'fixture', PILOTDECK_PROXY: 'http://proxy.invalid:1234', PILOTDECK_GATEWAY_PORT: '12345' }, mounted);
  assert.equal(result.status, 0, result.stderr); assert.equal(result.text, mounted);
  assert.equal(result.launch.proxy, 'http://proxy.invalid:1234'); assert.equal(result.launch.gateway, 'ws://127.0.0.1:12345/ws');
});

test('Entrypoint no-credential onboarding launches without fabricating model config', async () => {
  const result = await execute({ PILOTDECK_API_KEY: '' }); assert.equal(result.status, 0, result.stderr); assert.equal(result.text, undefined); assert.ok(result.launch);
});

test('Entrypoint SOP without model config refuses before launch and retains original token', async () => {
  const result = await execute({ PILOTDECK_API_KEY: '', PILOTDECK_STAFFDECK_SOP_ENDPOINT: 'https://fixture.invalid', PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH: '/fixture', PILOTDECK_STAFFDECK_SOP_DEFAULT_ID: 'fixture' });
  assert.equal(result.status, 1); assert.equal(result.text, undefined); assert.equal(result.launch, undefined); assert.equal(result.tokenRetained, true);
});

test('Entrypoint ordinary defaults and quote backslash trailing newline credentials remain exact', async () => {
  const key = '"quoted" \\path\r\nlast\n\n'; const result = await execute({ PILOTDECK_API_KEY: key });
  assert.equal(result.status, 0, result.stderr); const config = parse(result.text);
  assert.equal(config.agent.model, 'openrouter/deepseek/deepseek-v4-flash'); assert.equal(config.model.providers.openrouter.apiKey, key);
  assert.equal(config.model.providers.openrouter.url, 'https://openrouter.ai/api/v1');
  assert.equal(config.router.tokenSaver.tiers.simple.model, 'openrouter/qwen/qwen3-8b');
});

test('Entrypoint mounted model config accepts isolated SOP append without replacing model authority', async () => {
  const mounted = 'schemaVersion: 1\nagent:\n  model: mounted/authority\n';
  const result = await execute({ PILOTDECK_STAFFDECK_SOP_ENDPOINT: 'https://fixture.invalid/#value', PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH: '/fixture/quoted "path"', PILOTDECK_STAFFDECK_SOP_DEFAULT_ID: 'null' }, mounted);
  assert.equal(result.status, 0, result.stderr); const config = parse(result.text);
  assert.equal(config.agent.model, 'mounted/authority'); assert.equal(config.modules.sop.defaultSopId, 'null'); assert.ok(result.text.startsWith(mounted));
});

test('Entrypoint malformed numeric SOP timeout refuses before modifying mounted config', async () => {
  const mounted = 'schemaVersion: 1\nagent:\n  model: mounted/authority\n';
  const result = await execute({ PILOTDECK_STAFFDECK_SOP_ENDPOINT: 'https://fixture.invalid', PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH: '/fixture', PILOTDECK_STAFFDECK_SOP_DEFAULT_ID: 'fixture', PILOTDECK_STAFFDECK_SOP_TIMEOUT_MS: '1200\nextra: injected' }, mounted);
  assert.equal(result.status, 1); assert.equal(result.text, mounted); assert.equal(result.launch, undefined); assert.equal(result.tokenRetained, true);
});

test('Entrypoint identical main and light model emits one original model definition', async () => {
  const model = 'fixture/same-model';
  const result = await execute({ PILOTDECK_MODEL: model, PILOTDECK_LIGHT_MODEL: model });
  assert.equal(result.status, 0, result.stderr); const config = parse(result.text);
  assert.deepEqual(Object.keys(config.model.providers.fixture.models), ['same-model']);
  assert.equal(config.model.providers.fixture.models['same-model'].capabilities.maxOutputTokens, 32768);
  assert.equal(config.agent.model, model); assert.equal(config.router.tokenSaver.judge, model);
});

test('Entrypoint interrupted generated write cannot publish a partial final config', async () => {
  const result = await execute({}, undefined, { failGeneration: true });
  assert.equal(result.status, 1); assert.equal(result.text, undefined); assert.equal(result.launch, undefined); assert.equal(result.tokenRetained, true);
  assert.deepEqual(result.candidates, []);
});

test('Entrypoint failed publication retains token and removes only original candidate', async () => {
  const result = await execute({}, undefined, { publication: 'failure' });
  assert.equal(result.status, 1); assert.equal(result.text, undefined); assert.equal(result.launch, undefined); assert.equal(result.tokenRetained, true); assert.deepEqual(result.candidates, []);
});

test('Entrypoint publication preserves config created by another writer before publish', async () => {
  const result = await execute({}, undefined, { publication: 'winner' });
  assert.equal(result.status, 0, result.stderr); assert.equal(parse(result.text).agent.model, 'concurrent/authority'); assert.deepEqual(result.candidates, []); assert.ok(result.launch);
});
