// Also used by standalone CommonJS process supervisors.
function logUiServerCatch(operation, error, context = {}) {
  try {
    const fields = {};
    try {
      for (const key of ['sessionId', 'runId', 'operationId', 'invocationId']) {
        const value = context[key];
        if (typeof value === 'string' && value.length > 0) fields[key] = value;
      }
    } catch { /* Diagnostic inspection cannot affect the caller. */ }
    const detail = { name: typeof error };
    try {
      if (error instanceof Error) {
        detail.name = 'Error';
        try { const name = error.name; if (typeof name === 'string') detail.name = name.slice(0, 128); } catch { /* Untrusted getter. */ }
        try { const code = error.code; if (typeof code === 'string') detail.code = code.slice(0, 128); } catch { /* Untrusted getter. */ }
      }
    } catch { /* Proxies may reject inspection. */ }
    const level = error === undefined || ['ENOENT', 'EEXIST'].includes(detail.code) || ['AbortError', 'SyntaxError'].includes(detail.name) ? 'debug' : 'warn';
    process.stderr.write(`${JSON.stringify({ source: 'pilotdeck.ui.catch', level, operation, ...fields, error: detail })}\n`);
  } catch {
    try { process.stderr.write('pilotdeck.ui.catch logging failed\n'); } catch { /* Terminal nonrecursive fallback. */ }
  }
}
module.exports = { logUiServerCatch };
