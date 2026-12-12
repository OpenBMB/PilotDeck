// Run the native fixture against the shipped shell without opening the installed
// client, contacting a provider or reusing the user's Electron profile.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const archive = fs.realpathSync(path.resolve(process.argv[2]));
assert.equal(path.basename(archive), 'app.asar');
assert.ok(fs.statSync(archive).isFile());
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pilotdeck-pico-'));
try {
  const env = { ...process.env, PILOT_HOME: path.join(profile, 'pilot'), PILOTDECK_PICO_ARCHIVE: archive };
  delete env.ELECTRON_RUN_AS_NODE;
  const result = spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking',
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu', '--ozone-platform=x11'] : []),
    path.resolve(__dirname, '../../../ui/e2e/desktop-companion.smoke.cjs'),
  ], { env, stdio: 'inherit', timeout: 90000, killSignal: 'SIGKILL' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, 'Pico acceptance failed');
  const report = JSON.parse(fs.readFileSync(path.join(profile, 'result.json'), 'utf8'));
  assert.ok(report.passed && report.packaged, 'Pico did not finish testing the packaged shell');
} finally {
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
