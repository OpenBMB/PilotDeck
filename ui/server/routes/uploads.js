import { logUiServerCatch } from "../utils/catchLog.js";
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { UploadStore } from '../../../src/gateway/dialog/UploadStore.js';
import { getPilotDeckGateway } from '../pilotdeck-bridge.js';
import { resolvePilotHome } from '../utils/pilotPaths.js';
import { readUploadLimits } from '../services/uploadLimits.js';

// Allow a full supported 500-file batch, but bound repeated disk/hash work.
export const previewRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  keyGenerator: req => req.user?.id != null
    ? `user:${req.user.id}` : ipKeyGenerator(req.ip || req.socket.remoteAddress || 'unknown'),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'PREVIEW_RATE_LIMITED', message: 'Too many image preview requests. Please retry later.' } },
});

// Base64 groups span three bytes. Preserve the trailing bytes between reads
// so large files can be encoded with bounded memory and response backpressure.
export function createPreviewEncoder(mimeType) {
  let remainder = Buffer.alloc(0);
  let started = false;
  return new Transform({
    transform(chunk, _encoding, callback) {
      if (!started) { this.push(`{"data":"data:${mimeType};base64,`); started = true; }
      const bytes = Buffer.concat([remainder, chunk]);
      const end = bytes.length - bytes.length % 3;
      if (end) this.push(bytes.subarray(0, end).toString('base64'));
      remainder = Buffer.from(bytes.subarray(end));
      callback();
    },
    flush(callback) {
      if (!started) this.push(`{"data":"data:${mimeType};base64,`);
      this.push(remainder.toString('base64') + '"}');
      callback();
    },
  });
}
async function listProjectRoots() {
  const gateway = await getPilotDeckGateway();
  const result = await gateway.listProjects();
  // Browser attachments are stored in the controlled UploadStore and do not
  // grant project-file browsing. Keep them available for General even though
  // PILOT_HOME is intentionally absent from gateway.listProjects().
  return [resolvePilotHome(process.env), ...result.projects.map((project) => project.projectKey)];
}

function createNativeUploadStore() {
  return new UploadStore({
  async resolveProject(projectKey) {
    const projects = await listProjectRoots();
    const match = projects.find((candidate) => path.resolve(candidate) === path.resolve(projectKey || ''));
    if (!match) {
      const error = new Error(`Unknown projectKey: ${projectKey}`);
      error.code = 'PROJECT_NOT_FOUND';
      throw error;
    }
    return match;
  },
  listProjects: listProjectRoots,
  ...readUploadLimits(),
  });
}

const store = createNativeUploadStore();

const cleanupTimer = setInterval(() => void store.cleanupExpired().catch((error) => {
  console.warn('[uploads] cleanup failed:', error);
}), 15 * 60 * 1000);
cleanupTimer.unref?.();

/**
 * HTTP consumer for an upload lifecycle provider. The default exported router
 * composes the local filesystem provider below; route behavior does not depend
 * on UploadStore internals.
 */
export function createUploadRoutes(lifecycle = store) {
  const router = express.Router();
  const storage = {
    _handleFile(req, file, callback) {
      const match = /^files\[([A-Za-z0-9._-]+)\]$/.exec(file.fieldname);
      if (!match) {
        const error = new Error(`Invalid multipart field: ${file.fieldname}`);
        error.code = 'UPLOAD_MANIFEST_MISMATCH';
        callback(error);
        return;
      }
      lifecycle.writePart(req.params.uploadId, match[1], file.stream)
        .then((attachment) => callback(null, attachment))
        .catch(error => {
          logUiServerCatch('ui.server.uploads.write_part', error);
          callback(error);
        });
    },
    _removeFile(_req, _file, callback) { callback(null); },
  };
  const uploadContent = multer({ storage, limits: { files: 500, fields: 20 } }).any();

  router.get('/limits', (_req, res) => res.json(readUploadLimits()));

  router.post('/', async (req, res) => {
    try {
      const record = await lifecycle.create(
        req.body?.projectKey,
        req.body?.files,
        typeof req.get('Idempotency-Key') === 'string' ? req.get('Idempotency-Key') : undefined,
      );
      return res.status(201).json({
        ...publicRecord(record),
        contentUrl: `/api/uploads/${record.uploadId}/content`,
        eventsUrl: `/api/uploads/${record.uploadId}/events`,
      });
    } catch (error) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:116", error);
      return sendError(res, error, req.id);
    }
  });

  router.post('/:uploadId/content', (req, res) => {
    uploadContent(req, res, async (error) => {
      if (error) {
        try {
          await lifecycle.fail(req.params.uploadId, error.code || 'UPLOAD_STREAM_INTERRUPTED', error.message);
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:126", __pilotdeckCaught);}
        return sendError(res, error, req.id);
      }
      try {
        return res.json(publicRecord(await lifecycle.complete(req.params.uploadId)));
      } catch (completeError) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:131", completeError);
        return sendError(res, completeError, req.id);
      }
    });
  });

  router.get('/:uploadId/events', async (req, res) => {
    let pendingRecord;
    let ready = false;
    let closed = false;
    let blocked = false;
    let pendingWrite;
    let terminalSeen = false;
    let unsubscribe;
    const releaseSubscription = () => {
      const release = unsubscribe;
      unsubscribe = undefined;
      release?.();
    };
    const close = () => {
      closed = true;
      req.off('close', close);
      res.off('close', close);
      res.off('error', close);
      res.off('drain', drain);
      pendingWrite = undefined;
      releaseSubscription();
    };
    const writeRecord = (record) => {
      blocked = sendEvent(res, eventName(record), record) === false;
      if (closed) return;
      if (isTerminal(record.status)) { close(); res.end(); }
      else if (blocked) res.once('drain', drain);
    };
    const drain = () => {
      if (closed) return;
      blocked = false;
      const record = pendingWrite;
      pendingWrite = undefined;
      if (record) writeRecord(record);
    };
    const publish = (record) => {
      if (closed || terminalSeen) return;
      if (isTerminal(record.status)) { terminalSeen = true; releaseSubscription(); }
      if (blocked) pendingWrite = record;
      else writeRecord(record);
    };
    req.on('close', close);
    res.on('close', close);
    res.on('error', close);
    try {
      unsubscribe = lifecycle.subscribe(req.params.uploadId, (record) => {
        if (closed) return;
        if (!ready) {
          pendingRecord = record;
          return;
        }
        publish(record);
      });
      if (closed) { releaseSubscription(); return; }
      const snapshot = await lifecycle.get(req.params.uploadId);
      if (closed || res.destroyed || res.writableEnded) { close(); return; }
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      ready = true;
      const current = pendingRecord ?? snapshot;
      publish(current);
    } catch (error) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:161", error);
      const disconnected = closed || res.destroyed || res.writableEnded;
      close();
      if (disconnected) return;
      if (res.headersSent) { res.destroy(); return; }
      return sendError(res, error, req.id);
    }
  });

  // Read from the controlled upload provider, never a client-supplied file path.
  // This router shares the authentication middleware of the upload endpoints.
  router.get('/:uploadId/attachments/:attachmentId/preview', previewRateLimiter, async (req, res) => {
    try {
      const record = await lifecycle.get(req.params.uploadId);
      const [attachment] = await lifecycle.verifyAttachment(
        record.uploadId,
        record.projectKey,
        [req.params.attachmentId],
      );
      if (!/^image\/[a-zA-Z0-9.+-]+$/.test(attachment.mimeType || '')) {
        return res.status(415).json({ error: { code: 'ATTACHMENT_NOT_IMAGE', message: 'Attachment is not an image.' } });
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.type('json');
      await pipeline(createReadStream(attachment.path), createPreviewEncoder(attachment.mimeType), res);
    } catch (error) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:183", error);
      if (res.headersSent || res.destroyed) { res.destroy(); return; }
      return sendError(res, error, req.id);
    }
  });

  router.get('/:uploadId', async (req, res) => {
    try { return res.json(publicRecord(await lifecycle.get(req.params.uploadId))); }
    catch (error) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:191", error); return sendError(res, error, req.id); }
  });

  router.delete('/:uploadId', async (req, res) => {
    try { await lifecycle.cancel(req.params.uploadId); return res.status(204).end(); }
    catch (error) {
      logUiServerCatch("ui.ui/server/routes/uploads.js:196", error); return sendError(res, error, req.id); }
  });

  return router;
}

function publicRecord(record) {
  return {
    uploadId: record.uploadId,
    status: record.status,
    totalBytes: record.totalBytes,
    uploadedBytes: record.uploadedBytes,
    percent: record.totalBytes === 0 ? 100 : Math.min(100, Math.round((record.uploadedBytes / record.totalBytes) * 10000) / 100),
    expiresAt: record.expiresAt,
    ...(record.attachments ? { attachments: record.attachments.map(({ path: _path, ...item }) => item) } : {}),
    ...(record.errorCode ? { errorCode: record.errorCode } : {}),
    ...(record.errorMessage ? { errorMessage: record.errorMessage } : {}),
  };
}

function sendEvent(res, event, record) {
  return res.write(`event: ${event}\ndata: ${JSON.stringify(publicRecord(record))}\n\n`);
}
function eventName(record) {
  if (record.status === 'created') return 'upload_started';
  if (record.status === 'completed') return 'upload_completed';
  if (record.status === 'failed') return 'upload_failed';
  return 'upload_progress';
}
function isTerminal(status) { return ['completed', 'failed', 'cancelled', 'expired'].includes(status); }
function envNumber(name) { const value = Number(process.env[name]); return Number.isFinite(value) && value > 0 ? value : undefined; }
function sendError(res, error, requestId) {
  const code = typeof error?.code === 'string' ? error.code : 'gateway_request_failed';
  const statuses = {
    PROJECT_NOT_FOUND: 404, UPLOAD_NOT_FOUND: 404, UPLOAD_CONCURRENCY_LIMIT: 429,
    UPLOAD_MANIFEST_INVALID: 400, UPLOAD_MANIFEST_MISMATCH: 400,
    UPLOAD_FILE_TOO_LARGE: 413, UPLOAD_TASK_TOO_LARGE: 413,
    UPLOAD_INTEGRITY_MISMATCH: 422, UPLOAD_INVALID_STATE: 409, UPLOAD_ALREADY_COMPLETED: 409,
    UPLOAD_NOT_COMPLETED: 409, ATTACHMENT_EXPIRED: 410, PROJECT_PATH_FORBIDDEN: 403,
    ATTACHMENT_NOT_FOUND: 404, ATTACHMENT_TAMPERED: 422,
  };
  return res.status(statuses[code] || 500).json({ error: {
    code, message: error instanceof Error ? error.message : String(error),
    ...(error?.details ? { details: error.details } : {}),
    ...(requestId ? { requestId } : {}),
  } });
}

const router = createUploadRoutes();
export { store as uploadStore };
export default router;
