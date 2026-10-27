import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from 'node:timers/promises';
import test from "node:test";

const loader = new URL("../../ui/server/utils/plugin-loader.js", import.meta.url).href;
const worker = `
  import { updatePluginsConfig } from ${JSON.stringify(loader)};
  import fs from 'node:fs';
  const [name, mode, release] = process.argv.slice(1);
  process.send('attempting');
  try {
    updatePluginsConfig(config => {
      fs.writeSync(1, 'acquired\\n');
      if (mode === 'hold') {
        const deadline = Date.now() + 5000;
        while (!fs.existsSync(release)) {
          if (Date.now() > deadline) throw new Error('fixture release timeout');
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
        }
      }
      if (mode === 'fail') throw new Error('mutation failed');
      return { ...config, [name]: { enabled: true } };
    });
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  process.disconnect();
`;

function runWorker(home, name, mode = 'write') {
    const env = { ...process.env, HOME: home };
    delete env.NODE_OPTIONS;
    const child = spawn(process.execPath, ["--input-type=module", "-e", worker, name, mode, join(home, 'release')], {
      env, stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    let stderr = "", output = "", entered = false;
    const attempting = once(child, 'message');
    const acquired = new Promise(resolve => child.stdout.on('data', chunk => {
      output += chunk;
      if (output.includes('acquired\n')) { entered = true; resolve(); }
    }));
    child.stderr.on("data", chunk => { stderr += chunk; });
    const done = once(child, 'exit').then(([code, signal]) => ({ code, signal, stderr }));
    return { child, attempting, acquired, done, get entered() { return entered; } };
}

async function fixture(action) {
  const home = mkdtempSync(join(tmpdir(), "pilotdeck-plugin-lock-"));
    const pilotdeck = join(home, ".pilotdeck");
    const configPath = join(pilotdeck, "plugins.json");
    mkdirSync(pilotdeck, { recursive: true });
    writeFileSync(configPath, JSON.stringify({ original: { enabled: false } }), { mode: 0o600 });
    const workers = [];
    const start = (...args) => { const w = runWorker(home, ...args); workers.push(w); return w; };
  try { await action({ home, dir: pilotdeck, configPath, start }); }
  finally {
    for (const w of workers) if (w.child.exitCode === null && w.child.signalCode === null) w.child.kill('SIGKILL');
    await Promise.allSettled(workers.map(w => w.done));
    rmSync(home, { recursive: true, force: true });
  }
}

test("independent processes reread config after waiting for the writer", { timeout: 10000 }, async () => {
  await fixture(async ({ home, configPath, start }) => {
    const first = start('alpha', 'hold');
    await first.acquired;
    const second = start('beta');
    await second.attempting;
    await delay(100);
    assert.equal(second.entered, false, 'second process must wait outside the mutation');
    writeFileSync(join(home, 'release'), 'ok');
    assert.equal((await first.done).code, 0);
    assert.equal((await second.done).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(configPath, "utf8")), {
      original: { enabled: false }, alpha: { enabled: true }, beta: { enabled: true },
    });
  });
});

test('a killed lock owner releases the transaction without losing prior config', { timeout: 10000 }, async () => {
  await fixture(async ({ configPath, start }) => {
    const first = start('alpha', 'hold');
    await first.acquired;
    first.child.kill('SIGKILL');
    assert.equal((await first.done).signal, 'SIGKILL');
    assert.equal((await start('beta').done).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')), {
      original: { enabled: false }, beta: { enabled: true },
    });
  });
});

test('failed mutation releases its lock and leaves the original JSON unchanged', { timeout: 10000 }, async () => {
  await fixture(async ({ configPath, dir, start }) => {
    const original = readFileSync(configPath, 'utf8');
    assert.equal((await start('alpha', 'fail').done).code, 1);
    assert.equal(readFileSync(configPath, 'utf8'), original);
    assert.equal((await start('beta').done).code, 0);
    assert.equal(readdirSync(dir).some(name => name.endsWith('.tmp')), false);
  });
});

test('mutation refuses corrupt persisted JSON instead of overwriting it', { timeout: 10000 }, async () => {
  await fixture(async ({ configPath, start }) => {
    writeFileSync(configPath, '{broken');
    assert.equal((await start('alpha').done).code, 1);
    assert.equal(readFileSync(configPath, 'utf8'), '{broken');
  });
});
