/** @typedef {import('../../src/model/cache/CacheAffinity.js').CacheAffinityConfig} Affinity */
/** @typedef {import('../../src/model/cache/CacheAffinity.js').CacheAffinityMethod} Method */

/**
 * @param {Affinity | undefined} config
 * @param {string} modelId
 */
export function modelAffinityEnabled(config, modelId) {
  return config?.enabled === true
    && (config.models === undefined || (Array.isArray(config.models) && config.models.includes(modelId)));
}

/**
 * @param {Affinity} config
 * @param {Record<string, Method>} methods
 * @returns {Affinity}
 */
function withMethods(config, methods) {
  const { methods: _previous, ...rest } = config;
  return Object.keys(methods).length ? { ...rest, methods } : rest;
}

/**
 * Only narrow a provider-wide opt-in when a user explicitly switches a model off.
 * @param {Affinity | undefined} config
 * @param {string[]} providerModels
 * @param {string} modelId
 * @param {boolean} enabled
 * @param {Method} [method]
 * @param {string} [header]
 * @returns {Affinity | undefined}
 */
export function setModelAffinity(config, providerModels, modelId, enabled, method = 'header', header) {
  const active = modelAffinityEnabled(config, modelId);
  if (!enabled) {
    if (!active) return config;
    return forgetModelAffinity({ ...config, enabled: true, models: config?.models ?? providerModels }, modelId);
  }
  const next = { ...config, enabled: true };
  if (!active) next.models = [...(config?.enabled ? config.models ?? [] : []), modelId];
  const methods = { ...config?.methods };
  if (method === 'header') {
    delete methods[modelId];
    if (header) next.header = header;
  } else {
    methods[modelId] = method;
  }
  return withMethods(next, methods);
}

/**
 * @param {Affinity | undefined} config
 * @param {string} modelId
 * @returns {Affinity | undefined}
 */
export function forgetModelAffinity(config, modelId) {
  if (!config) return config;
  const methods = { ...config.methods };
  delete methods[modelId];
  if (!config.models?.includes(modelId)) return withMethods(config, methods);
  const models = config.models.filter(id => id !== modelId);
  if (models.length) return withMethods({ ...config, models }, methods);
  // An empty list is invalid and omitting the list while enabled would opt in every model.
  return { enabled: false, ...(config.header && { header: config.header }) };
}

/**
 * Protocol changes must never silently turn a native field into a header.
 * @param {Affinity} config
 * @param {string[]} models
 * @param {readonly Method[]} allowed
 * @returns {Affinity}
 */
export function affinityForProtocol(config, models, allowed) {
  if (!allowed.length) return withMethods({ ...config, enabled: false }, {});
  let next = config;
  for (const [id, method] of Object.entries(config.methods ?? {})) {
    if (allowed.includes(method)) continue;
    next = forgetModelAffinity({ ...next, models: next.models ?? models }, id);
  }
  return next;
}
