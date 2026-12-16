import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { posix } from 'node:path';
import type { ChannelAttachment } from '../../gateway/protocol/types.js';
import type { SshWorkspace } from './SshWorkspace.js';

/** UploadStore has already verified these local files before this boundary. */
export async function prepareRemoteAttachments(workspace: SshWorkspace, attachments: ChannelAttachment[], verifiedUploadPaths: Set<string>, signal?: AbortSignal) {
  const result: ChannelAttachment[] = [];
  for (const attachment of attachments) {
    signal?.throwIfAborted();
    if (!attachment.path) { result.push(attachment); continue; }
    let path = attachment.path;
    if (verifiedUploadPaths.has(path)) {
      if ((await stat(path)).size > 10 * 1024 * 1024) throw new Error('Remote attachments are limited to 10 MiB per file.');
      const bytes = await readFile(path, { signal }), hash = createHash('sha256').update(bytes).digest('hex');
      const name = posix.basename(path.replace(/\\/g, '/'));
      const relative = `.tmp/chat-attachments/${hash}/${name}`;
      await workspace.mkdir(posix.dirname(relative), signal);
      const existing = await workspace.read(relative, signal).catch(error => { if (/No such file|os error 2\b/.test(String(error))) return undefined; throw error; });
      signal?.throwIfAborted();
      if (existing?.version !== hash) await workspace.write(relative, bytes, existing?.version ?? null, signal);
      path = posix.join(workspace.location.rootPath, relative);
    }
    const relative = posix.relative(workspace.location.rootPath, posix.resolve(workspace.location.rootPath, path));
    if (!relative || relative === '..' || relative.startsWith('../')) throw new Error('Attachment path is outside the remote workspace.');
    if (attachment.type === 'image' && attachment.content) { result.push({ ...attachment, path }); continue; }
    // Remote paths must never be passed to the desktop's filesystem resolver.
    // read_file performs image/PDF rendering and text reads through the provider.
    result.push({ ...attachment, path, type: 'text', content: `${attachment.type === 'text' ? attachment.content || '' : ''}\n[Remote attachment: ${attachment.name || posix.basename(path)}]\nFile on the SSH server: ${path}\nUse the workspace read_file tool when its contents are needed.` });
  }
  return result;
}
