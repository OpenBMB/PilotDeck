import type { BrowserWindow, OpenDialogOptions, OpenDialogReturnValue } from 'electron';
import { join } from 'node:path';

/** Returns only a selected path. Private keys never enter the upload bridge. */
export function createSshIdentityPicker(options: {
  home: string;
  chinese: () => boolean;
  showDialog: (owner: BrowserWindow, options: OpenDialogOptions) => Promise<OpenDialogReturnValue>;
}) {
  let pending = false;
  return async (owner: BrowserWindow): Promise<string | null> => {
    if (pending) return null;
    pending = true;
    try {
      const result = await options.showDialog(owner, {
        title: options.chinese() ? '选择 SSH 私钥文件' : 'Choose SSH private key',
        defaultPath: join(options.home, '.ssh'),
        properties: ['openFile', 'showHiddenFiles'],
      });
      return result.canceled || owner.isDestroyed() ? null : result.filePaths[0] ?? null;
    } finally { pending = false; }
  };
}
