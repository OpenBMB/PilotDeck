export function logCatch(level, operation, error, expectedCodes = []) {
  try {
    const code = error && typeof error === 'object' ? error.code : undefined;
    const name = error && typeof error === 'object' ? error.name : undefined;
    const effectiveLevel = name === 'AbortError' || expectedCodes.includes(code) ? 'debug' : level;
    const safeName = typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(name) ? name : typeof error;
    process.stderr.write(`${JSON.stringify({ source: 'pilotdeck.catch', level: effectiveLevel, operation, error: safeName })}\n`);
  } catch {
    try {
      process.stderr.write('pilotdeck.catch level=warn operation=logging.unavailable\n');
    } catch {
      // No reliable stderr remains; this terminal guard must not recurse.
    }
  }
}
