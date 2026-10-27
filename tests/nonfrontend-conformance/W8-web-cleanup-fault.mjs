import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.W8_CLEANUP_PROFILE;
globalThis.W8_FAIL_AFTER_PLUGIN = async () => {
  const deadline = Date.now() + 20000;
  while (!fs.existsSync(path.join(root, 'release-failure'))) {
    if (Date.now() > deadline) throw Error('W8 fixture release timed out');
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw Error('W8 injected late startup failure after actual plugin readiness');
};
registerHooks({ load(url, context, next) {
  const loaded = next(url, context);
  if (url === new URL('ui/server/index.js', process.env.W8_CANDIDATE_URL).href) {
    const source = Buffer.from(loaded.source).toString();
    const marker = 'await startPilotDeckConfigWatcher({';
    if (source.split(marker).length !== 2) throw Error('Expected exactly one startup fault boundary');
    fs.writeFileSync(path.join(root, 'fault-hook.json'), JSON.stringify({ url, marker, insertion: 'await globalThis.W8_FAIL_AFTER_PLUGIN();', at: new Date().toISOString() }));
    return { ...loaded, source: source.replace(marker, 'await globalThis.W8_FAIL_AFTER_PLUGIN();\n' + marker) };
  }
  return loaded;
} });
