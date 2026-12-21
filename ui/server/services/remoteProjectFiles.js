import { posix } from 'node:path';
import { createHash } from 'node:crypto';
import mime from 'mime-types';
import { getPilotDeckGateway } from '../pilotdeck-bridge.js';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';

export async function handleRemoteProjectFiles(req, res, workspace, projectKey, next) {
  const root = workspace.location.rootPath;
  const relative = input => {
    if (typeof input !== 'string' || input.includes('\0')) throw new Error('Invalid remote file path.');
    const result = posix.relative(root, posix.resolve(root, input));
    if (result === '..' || result.startsWith('../')) throw new Error('Path is outside the remote workspace.');
    return result || '.';
  };
  const mutate = async operation => (await getPilotDeckGateway()).manageCheckpoints({ projectKey, sessionKey: "filesystem:user", action: "filesystem", fileOperation: operation });
  // A download or preview can span several RPCs across a reconnect.
  const release = workspace.connection.retain();
  try {
    const endpoint = req.path;
    if (endpoint.endsWith('/files/upload')) { req.projectRoot = projectKey; return next(); }
    if (endpoint.endsWith('/files/upload/check')) {
      const names = req.body?.relativePaths;
      if (!Array.isArray(names) || !names.length || names.length > 1000) throw new Error('Invalid upload manifest.');
      const conflicts = [];
      for (const name of names) {
        const path = relative(posix.join(req.body.targetPath || '.', name));
        const exists = await workspace.stat(path).then(() => true, e => { if (/No such file|os error 2\b/.test(String(e))) return false; throw e; });
        if (exists) conflicts.push(name);
      }
      return conflicts.length ? res.status(409).json({ conflicts, error: { code: 'UPLOAD_FILE_EXISTS', message: 'Destination already exists.' } }) : res.json({ success: true });
    }
    if (endpoint.includes('/files/preview/')) {
      const path = relative(req.query.path ?? req.query.filePath), file = await workspace.read(path);
      const parent = join(projectKey, '.tmp'); await mkdir(parent, { recursive: true });
      const cache = await mkdtemp(join(parent, 'remote-preview-'));
      try { await writeFile(join(cache, posix.basename(path)), file.bytes, { mode: 0o600 }); }
      catch (error) { await rm(cache, { recursive: true, force: true }); throw error; }
      const cleanup = () => { void rm(cache, { recursive: true, force: true }); };
      res.once('finish', cleanup); res.once('close', cleanup);
      req.projectRoot = cache; req.query.path = posix.basename(path); req.query.filePath = posix.basename(path);
      return next();
    }
    if (req.method === 'GET' && endpoint.endsWith('/download')) {
      const entries = (await workspace.call('fs.scan')).entries;
      if (entries.length > 1000 || entries.reduce((n, e) => n + e.size, 0) > 64 * 1024 * 1024) throw new Error('Remote project download exceeds the 1,000-file / 64 MiB limit.');
      const zip = new JSZip();
      for (const entry of entries) zip.file(entry.path, (await workspace.read(entry.path)).bytes);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(posix.basename(root) + '.zip')}`);
      return res.end(await zip.generateAsync({ type: 'nodebuffer' }));
    }
    if (req.method === 'GET' && endpoint.endsWith('/file')) {
      const path = relative(req.query.filePath), file = await workspace.read(path);
      return res.json({ content: file.bytes.toString('utf8'), path: posix.join(root, path), hash: file.version });
    }
    if (req.method === 'PUT' && endpoint.endsWith('/file')) {
      const result = await mutate({ operation: 'save', path: relative(req.body.filePath), content: req.body.content, expectedHash: req.body.expectedHash, expectedContent: req.body.expectedContent });
      return res.json(result);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && (endpoint.endsWith('/files/content') || endpoint.includes('/preview/'))) {
      let path = relative(req.query.path ?? req.query.filePath ?? req.params[0] ?? 'index.html');
      if ((await workspace.stat(path)).type === 'directory') path = posix.join(path, 'index.html');
      const file = await workspace.read(path);
      res.setHeader('Content-Type', mime.lookup(path) || 'application/octet-stream'); res.setHeader('X-PilotDeck-Content-SHA256', file.version);
      res.setHeader('Content-Length', file.bytes.length); res.setHeader('Cache-Control', 'no-store');
      if (req.query.download) res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(posix.basename(path))}`);
      if (req.headers.range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        let start = match?.[1] ? Number(match[1]) : Math.max(0, file.bytes.length - Number(match?.[2] || 0));
        let end = match?.[1] && match?.[2] ? Number(match[2]) : file.bytes.length - 1;
        if (!match || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= file.bytes.length) { res.setHeader('Content-Range', `bytes */${file.bytes.length}`); res.removeHeader('Content-Length'); return res.status(416).end(); }
        end = Math.min(end, file.bytes.length - 1);
        res.status(206); res.setHeader('Content-Range', `bytes ${start}-${end}/${file.bytes.length}`); res.setHeader('Content-Length', end - start + 1);
        return req.method === 'HEAD' ? res.end() : res.end(file.bytes.subarray(start, end + 1));
      }
      res.setHeader('Accept-Ranges', 'bytes');
      return req.method === 'HEAD' ? res.end() : res.end(file.bytes);
    }
    if (req.method === 'GET' && (endpoint.endsWith('/files') || endpoint.endsWith('/files/index'))) {
      const result = await workspace.call('fs.scan', { includeDirs: true });
      if (endpoint.endsWith('/index')) {
        const query = String(req.query.query ?? '').toLowerCase(), offset = Number(req.query.cursor ?? 0), limit = Number(req.query.limit ?? 100);
        if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error('Invalid pagination.');
        const matches = result.entries.filter(e => e.path.toLowerCase().includes(query)).sort((a, b) => a.path.localeCompare(b.path));
        return res.json({ projectKey, items: matches.slice(offset, offset + limit).map(e => ({ ...e, id: createHash('sha256').update(projectKey + '\0' + e.path).digest('hex'), name: posix.basename(e.path), relativePath: e.path, kind: e.type })), ...(offset + limit < matches.length ? { nextCursor: String(offset + limit) } : {}) });
      }
      const tree = [], directories = new Map([['', tree]]);
      for (const entry of result.entries) {
        const parts = entry.path.split('/'); let parent = tree, current = '';
        for (let i = 0; i < parts.length; i++) {
          const name = parts[i]; current = current ? `${current}/${name}` : name;
          if (i === parts.length - 1 && entry.type === 'file') parent.push({ name, path: posix.join(root, current), type: 'file', size: entry.size, modified: new Date(entry.mtimeMs).toISOString() });
          else {
            if (!directories.has(current)) { const children = []; parent.push({ name, path: posix.join(root, current), type: 'directory', children }); directories.set(current, children); }
            parent = directories.get(current);
          }
        }
      }
      return res.json(tree);
    }
    if (req.method === 'POST' && endpoint.endsWith('/files/create')) {
      if (typeof req.body.name !== 'string' || !req.body.name || /[/\\\0]/.test(req.body.name) || ['.', '..'].includes(req.body.name)) throw new Error('Invalid name.');
      const path = relative(posix.join(req.body.parentPath || root, req.body.name));
      return res.json(await mutate({ operation: req.body.type === 'directory' ? 'mkdir' : 'create', path }));
    }
    if (req.method === 'PUT' && endpoint.endsWith('/files/rename')) {
      if (typeof req.body.newName !== 'string' || !req.body.newName || /[/\\\0]/.test(req.body.newName) || ['.', '..'].includes(req.body.newName)) throw new Error('Invalid name.');
      const path = relative(req.body.oldPath);
      return res.json(await mutate({ operation: 'rename', path, newPath: posix.join(posix.dirname(path), req.body.newName) }));
    }
    if (req.method === 'DELETE' && endpoint.endsWith('/files')) return res.json(await mutate({ operation: 'delete', path: relative(req.body.path) }));
    return res.status(501).json({ error: 'This file operation is not available for remote projects. No local operation was performed.' });
  } catch (error) {
    return res.status(/CONFLICT|changed|FILE_CHANGED/i.test(error.message) ? 409 : /No such file|os error 2\b/.test(error.message) ? 404 : 400).json({ error: error.message });
  } finally { release(); }
}
