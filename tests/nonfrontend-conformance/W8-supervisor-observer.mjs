import { createRuntimeSupervisor } from '../../ui/server/webRuntimeSupervisor.js';
import { spawnManaged } from '../../ui/server/utils/processTree.js';

createRuntimeSupervisor({ mode: 'start-built', spawnImpl: (...args) => {
  const child = spawnManaged(...args);
  process.send?.({ type: 'child', pid: child.pid, argv: args[1], scope: child[Symbol.for('pilotdeck.processScope')] });
  child.on('managed-exit', (code, signal) => process.send?.({ type: 'managed-exit', pid: child.pid, code, signal }));
  return child;
} }).run();
