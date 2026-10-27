import { capturePluginDeletionTarget } from './plugin-loader.js';
import { capturePluginRuntimeParticipant } from './plugin-runtime-owner.js';
import { capturePluginServerDeletion } from './plugin-process-manager.js';

// Local owner evidence only. Gateway permission and cross-process coverage remain separate.
export function createPluginDeletionParticipant(pluginName, operationId) {
  const target = capturePluginDeletionTarget(pluginName);
  if (!target) return null;
  const owner = capturePluginRuntimeParticipant({ operationId, pluginName,
    pluginPath: target.pluginPath, managedRoot: target.managedRoot, device: target.device, inode: target.inode });
  const subprocess = capturePluginServerDeletion(pluginName, target.pluginPath);
  let stage = 'prepared';
  const assertStage = expected => {
    owner.assertOriginal();
    if (stage !== expected) throw new Error('Plugin deletion participant stage conflicts.');
  };
  return Object.freeze({ pluginName, pluginPath: target.pluginPath, managedRoot: target.managedRoot,
    async stop() {
      assertStage('prepared');
      target.assertOriginal();
      await subprocess.stop();
      target.assertOriginal();
      owner.record('stopped');
      stage = 'stopped';
    },
    commit() {
      assertStage('stopped');
      subprocess.assertStopped();
      owner.record('mutating');
      stage = 'mutating';
      target.commit();
      subprocess.assertStopped();
      owner.record('deleted');
      stage = 'deleted';
    },
    confirm() {
      assertStage('deleted');
      subprocess.assertStopped();
      target.assertDeleted();
      return Object.freeze({ operationId, pluginName, pluginPath: target.pluginPath,
        managedRoot: target.managedRoot, subprocess: 'stopped', files: 'absent', configuration: 'absent' });
    },
    cancel() {
      assertStage('stopped');
      subprocess.assertStopped();
      target.assertUnchanged();
      owner.record('cancelled');
      stage = 'cancelled';
    },
    release() {
      if (!['deleted', 'cancelled'].includes(stage)) throw new Error('Plugin deletion completion is unconfirmed.');
      assertStage(stage);
      subprocess.assertStopped();
      if (stage === 'deleted') target.assertDeleted();
      else target.assertUnchanged();
      owner.record('released');
      stage = 'released';
    },
  });
}
