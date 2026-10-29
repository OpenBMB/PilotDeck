import {Buffer} from 'node:buffer';

export const DEFAULT_WEBSOCKET_BUFFER_BYTES = 8 * 1024 * 1024;

/** Bounds local output buffering and tracks admitted writes until their callbacks. */
export function createWebSocketSendOwner({maxBufferedBytes = DEFAULT_WEBSOCKET_BUFFER_BYTES} = {}) {
  if (!Number.isSafeInteger(maxBufferedBytes) || maxBufferedBytes < 1) {
    throw new TypeError('WebSocket buffer limit must be a positive safe integer.');
  }
  const sockets = new WeakSet();
  const pending = new Set();
  let firstFailure;
  let stopping = false;
  let disposal;

  const attach = socket => {
    if (sockets.has(socket)) return !stopping;
    sockets.add(socket);
    const originalSend = socket.send.bind(socket);
    const writes = new Set();
    let pendingBytes = 0;
    socket.on('close', () => {
      for (const write of [...writes]) write.finish(new Error('WebSocket closed before send confirmation.'));
    });
    socket.send = (data, options, callback) => {
      if (typeof options === 'function') { callback = options; options = undefined; }
      const bytes = typeof data === 'string' ? Buffer.byteLength(data)
        : data instanceof ArrayBuffer ? data.byteLength
        : ArrayBuffer.isView(data) ? data.byteLength
        : Buffer.byteLength(String(data));
      // Include the maximum WebSocket frame header when reserving this write.
      const reservedBytes = bytes + 14;
      const overloaded = Math.max(socket.bufferedAmount || 0, pendingBytes) + reservedBytes > maxBufferedBytes;
      if (stopping || socket.readyState !== 1 || overloaded) {
        if (overloaded) socket.terminate();
        callback?.(new Error(stopping ? 'WebSocket output is shutting down.' : 'WebSocket output is unavailable.'));
        return false;
      }
      let resolve;
      const write = {promise: new Promise(done => {resolve = done;}), finish: null};
      let settled = false;
      write.finish = error => {
        if (settled) return;
        settled = true;
        writes.delete(write);
        pending.delete(write);
        pendingBytes -= reservedBytes;
        if (error && !firstFailure) firstFailure = error;
        resolve(error);
        callback?.(error);
      };
      pending.add(write);
      writes.add(write);
      pendingBytes += reservedBytes;
      try { originalSend(data, options, write.finish); }
      catch (error) {
        if (settled) throw error;
        write.finish(error);
        return false;
      }
      return true;
    };
    if (stopping) { socket.terminate(); return false; }
    return true;
  };

  const disposeAsync = () => {
    if (disposal) return disposal;
    stopping = true;
    disposal = Promise.all([...pending].map(write => write.promise)).then(() => {
      if (firstFailure) throw firstFailure;
    });
    return disposal;
  };

  return {attach, disposeAsync, get isDisposed() {return stopping;}};
}
