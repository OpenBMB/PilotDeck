import {writeFile} from 'node:fs/promises';
import {defaultCronConfig} from '../../src/cron/config/parseCronConfig.js';
import {CronRuntime} from '../../src/cron/runtime/CronRuntime.js';

const [pilotHome, projectKey, resultPath] = process.argv.slice(2);
let effects = 0;
let closes = 0;
const runtime = new CronRuntime({config: defaultCronConfig(), pilotHome, projectKey,
  skipToolCreation: true, now: () => new Date('2026-10-28T00:00:00Z'),
  logger: {info() {}, warn() {}}});
runtime.bindAgentGateway({
  async *submitTurn() { effects++; throw new Error('Recovery must not dispatch'); },
  async abortTurn() { throw new Error('No live turn'); },
  async closeSession() { closes++; },
});
let outcome;
try {
  await runtime.start();
  await runtime.runTickOnce();
  outcome = {state: 'started', closesBeforeStop: closes};
} catch (error) {
  outcome = {state: 'refused', code: error.code, reason: error.reason, closesBeforeStop: closes};
} finally {
  await runtime.stop();
}
await writeFile(resultPath, JSON.stringify({pid: process.pid, ...outcome, effects, closes}) + '\n');
