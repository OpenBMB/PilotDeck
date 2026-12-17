/**
 * documents.js — REST lane for OOXML office documents (.docx/.xlsx/.pptx).
 *
 * Mounted at /api/projects in ui/server/index.js (next to projectsRoutes);
 * every route is :projectName/documents/* and inherits authenticateToken.
 *
 * Editing is client-side: the vanilla viewers serialize the edited document
 * and hand the bytes to this lane to persist. There is no server-side OOXML
 * parsing here — the server only validates the path, enforces the concurrent-
 * edit guard, and writes the bytes atomically.
 *
 * POST /:projectName/documents/write
 *   body { filePath, baseSha256 }  +  raw document bytes as the request body
 *     (application/octet-stream; the client also accepts a JSON wrapper
 *      { filePath, baseSha256, bytes: base64 } for convenience).
 *   -> 200 { size, sha256 }
 *   -> 412 when baseSha256 is missing or no longer matches the file on disk
 *      (concurrent-edit guard: the file changed since the client loaded it).
 *   -> 413 when the document exceeds the 50 MB limit.
 *
 * The write is atomic: bytes land in a temp file in the same directory and
 * are renamed over the target, so a crash never leaves a half-written office
 * file behind.
 */
import express from 'express';
import { promises as fsPromises } from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { extractProjectDirectory } from '../projects.js';
import { isOfficeFormat, sha256Of } from '../services/documentService.js';

const router = express.Router();

const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function resolveProjectDocumentPath(projectName, requestedPath) {
  if (!requestedPath || typeof requestedPath !== 'string') {
    throw httpError(400, 'Invalid file path');
  }
  const projectRoot = await extractProjectDirectory(projectName).catch(() => null);
  if (!projectRoot) {
    throw httpError(404, 'Project not found');
  }
  const resolved = path.isAbsolute(requestedPath)
    ? path.resolve(requestedPath)
    : path.resolve(projectRoot, requestedPath);
  const normalizedRoot = path.resolve(projectRoot) + path.sep;
  if (!resolved.startsWith(normalizedRoot)) {
    throw httpError(403, 'Path must be under project root');
  }
  return resolved;
}

function officeFormatOf(resolvedPath) {
  const ext = path.extname(resolvedPath).slice(1).toLowerCase();
  if (!isOfficeFormat(ext)) {
    throw httpError(415, `Not a supported office document (.${ext || 'no extension'})`);
  }
  return ext;
}

/**
 * Extract the document bytes from the request. Supports two body shapes:
 *  - raw binary body (content-type application/octet-stream or the viewer's
 *    blob mime): the body IS the document.
 *  - JSON wrapper { filePath, baseSha256, bytes: <base64> }: used when the
 *    client prefers a single JSON payload.
 * Returns { bytes: Buffer, filePath?: string, baseSha256?: string }.
 */
function parseWriteBody(req) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const body = req.body ?? {};
    const raw = body.bytes;
    if (typeof raw !== 'string' || raw.length === 0) {
      throw httpError(400, 'Missing document bytes');
    }
    let bytes;
    try {
      bytes = Buffer.from(raw, 'base64');
    } catch {
      throw httpError(400, 'Document bytes are not valid base64');
    }
    return { bytes, filePath: body.filePath, baseSha256: body.baseSha256 };
  }
  // Raw binary body: express raw() middleware populates req.body as a Buffer.
  const bytes = Buffer.isBuffer(req.body) ? req.body : null;
  if (!bytes) {
    throw httpError(400, 'Missing document bytes');
  }
  return { bytes };
}

function respondWithError(res, error) {
  const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
  if (statusCode >= 500) {
    console.error('Documents route error:', error);
  }
  if (!res.headersSent) {
    res.status(statusCode).json({ error: error?.message || 'Document request failed' });
  }
}

router.post(
  '/:projectName/documents/write',
  express.raw({ type: () => true, limit: `${MAX_DOCUMENT_BYTES + 1024}b` }),
  async (req, res) => {
    try {
      const parsed = parseWriteBody(req);
      // filePath/baseSha256 may come from the JSON wrapper or the query string.
      const filePath = parsed.filePath ?? req.query.path ?? req.query.filePath;
      const baseSha256 = parsed.baseSha256 ?? req.query.baseSha256;

      const resolved = await resolveProjectDocumentPath(req.params.projectName, filePath);
      officeFormatOf(resolved);

      const bytes = parsed.bytes;
      if (bytes.length === 0) {
        throw httpError(400, 'Document bytes are empty');
      }
      if (bytes.length > MAX_DOCUMENT_BYTES) {
        throw httpError(413, 'Document exceeds the 50 MB limit');
      }

      // Concurrent-edit guard: baseSha256 is REQUIRED. Refuse when the file
      // changed on disk since the client loaded it (or the sha is absent).
      if (typeof baseSha256 !== 'string' || !baseSha256) {
        throw httpError(412, 'Missing baseSha256: the document must be saved against the version it was loaded from.');
      }
      let current;
      try {
        current = await fsPromises.readFile(resolved);
      } catch {
        throw httpError(404, 'File not found');
      }
      if (sha256Of(current) !== baseSha256) {
        throw httpError(
          412,
          'Document changed on disk since it was loaded. Reload and try again.',
        );
      }

      // Atomic write: temp file in the same directory, then rename over target.
      const newSha = sha256Of(bytes);
      const tempPath = path.join(
        path.dirname(resolved),
        `.${path.basename(resolved)}.${randomBytes(6).toString('hex')}.tmp`,
      );
      await fsPromises.writeFile(tempPath, bytes);
      try {
        await fsPromises.rename(tempPath, resolved);
      } catch (error) {
        await fsPromises.rm(tempPath, { force: true }).catch(() => {});
        throw error;
      }
      res.json({ size: bytes.length, sha256: newSha });
    } catch (error) {
      respondWithError(res, error);
    }
  },
);

export default router;