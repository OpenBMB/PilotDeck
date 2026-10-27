import assert from 'node:assert/strict';
import test from 'node:test';
import { pickNativeFolder } from '../../ui/server/utils/nativeFolderPicker.js';

test('Linux picker tries kdialog when zenity is not installed', async () => {
  const commands = [];
  const execFileAsync = async command => {
    commands.push(command);
    if (command === 'zenity') throw Object.assign(new Error('spawn zenity ENOENT'), { code: 'ENOENT' });
    return { stdout: '/virtual/w6/project\n' };
  };
  const picked = await pickNativeFolder({ platform: 'linux', execFileAsync });
  assert.equal(picked, '/virtual/w6/project');
  assert.deepEqual(commands, ['zenity', 'kdialog']);
});

test('Linux picker cancellation does not invoke another dialog', async () => {
  const commands = [];
  const result = await pickNativeFolder({ platform: 'linux', execFileAsync: async command => {
    commands.push(command);
    throw Object.assign(new Error('cancelled'), { code: 1 });
  } });
  assert.equal(result, null);
  assert.deepEqual(commands, ['zenity']);
});
