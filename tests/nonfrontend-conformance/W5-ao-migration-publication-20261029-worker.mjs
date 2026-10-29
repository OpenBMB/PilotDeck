import fs from 'node:fs';
import path from 'node:path';
import {syncBuiltinESMExports} from 'node:module';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {WorkCycleStore} from '../../src/always-on/storage/WorkCycleStore.js';

const [home] = process.argv.slice(2);
const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey: path.join(home, 'project')});
const rename = fs.promises.rename;
fs.promises.rename = async (source, target) => {
  await rename(source, target);
  if (String(target) === paths.stateFile) {
    process.send({type: 'state-published', pid: process.pid});
    await new Promise(() => {});
  }
};
syncBuiltinESMExports();
await new WorkCycleStore(paths).migrateFromLegacy();
throw new Error('Crash fixture must be killed at its publication barrier.');
