import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { parse, stringify } from 'yaml';
import ts from 'typescript';

test('setup saves controlled credentials under selected new PILOT_HOME without creating default home directory', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'setup-home-'));
  const selected = join(root, 'selected', 'nested'); const fallback = join(root, 'fallback-home');
  const config = join(root, 'separate-config', 'pilotdeck.yaml');
  const source = ts.transpileModule(readFileSync('src/cli/commands/gatewaySetup.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({ saveWeixinCredentials, loadWeixinCredentials, enableWeixinConfig })`, {
    process: { env: { PILOT_HOME: selected, PILOTDECK_CONFIG_PATH: config } },
    existsSync, mkdirSync, readFileSync, writeFileSync, dirname, join, homedir: () => fallback,
    parseYaml: parse, stringifyYaml: stringify, logCaughtError() {},
  });
  const credentials = { baseUrl: 'http://controlled.invalid', botToken: 'local-fixture-token', accountId: 'fixture-account' };
  try {
    api.saveWeixinCredentials(credentials);
    assert.deepEqual(JSON.parse(await readFile(join(selected, 'weixin-credentials.json'), 'utf8')), credentials);
    assert.deepEqual(JSON.parse(JSON.stringify(api.loadWeixinCredentials())), credentials);
    assert.equal(existsSync(join(fallback, '.pilotdeck')), false);
    api.enableWeixinConfig();
    assert.deepEqual(parse(await readFile(config, 'utf8')), { adapters: { weixin: { enabled: true } } });
    assert.equal(existsSync(join(selected, 'pilotdeck.yaml')), false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
