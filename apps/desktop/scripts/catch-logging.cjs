/** Packaging scripts share the existing stderr console channel. */
module.exports = function logCatch(level, operation, error) {
  try {
    const safe = value => typeof value === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(value) ? value : undefined;
    console.warn("pilotdeck.catch", { level, operation, error: { name: safe(error?.name) || typeof error, code: safe(error?.code) } });
  } catch {
    // Console failure cannot be logged recursively or replace the script's result.
  }
};
