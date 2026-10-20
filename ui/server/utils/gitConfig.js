import { logUiServerCatch } from "./catchLog.js";
import { spawn } from 'child_process';

function spawnAsync(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: process.platform === 'win32',
    });
    let stdout = '';
    child.stdout.on('data', (data) => { stdout += data.toString(); });
    child.on('error', (error) => { reject(error); });
    child.on('close', (code) => {
      if (code === 0) { resolve({ stdout }); return; }
      reject(new Error(`Command failed with code ${code}`));
    });
  });
}

/**
 * Read git configuration from system's global git config
 * @returns {Promise<{git_name: string|null, git_email: string|null}>}
 */
export async function getSystemGitConfig() {
  try {
    const [nameResult, emailResult] = await Promise.all([
      spawnAsync('git', ['config', '--global', 'user.name']).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/utils/gitConfig.js:26", __pilotdeckCaught); return  ({ stdout: '' }); }),
      spawnAsync('git', ['config', '--global', 'user.email']).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/utils/gitConfig.js:27", __pilotdeckCaught); return  ({ stdout: '' }); })
    ]);

    return {
      git_name: nameResult.stdout.trim() || null,
      git_email: emailResult.stdout.trim() || null
    };
  } catch (error) {
      logUiServerCatch("ui.ui/server/utils/gitConfig.js:34", error);
    return { git_name: null, git_email: null };
  }
}
