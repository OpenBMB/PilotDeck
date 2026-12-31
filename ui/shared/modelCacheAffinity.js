/** @typedef {import('../../src/model/cache/CacheAffinity.js').CacheAffinityConfig} Affinity */
/** @typedef {import('../../src/model/cache/CacheAffinity.js').CacheAffinityMethod} Method */

/**
 * @param {Affinity | undefined} config
 * @param {string} modelId
 */
export function modelAffinityEnabled(config, modelId) {
  return config?.enabled === true
    && !config.disabledModels?.includes(modelId)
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
 * An empty list is invalid. Omitting the list while enabled would opt in every model.
 * @param {Affinity} config
 * @param {string[]} models
 * @returns {Affinity}
 */
function withSelectedModels(config, models) {
  const { models: _previous, ...rest } = config;
  return models.length ? { ...rest, models } : { ...rest, enabled: false };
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
  const next = { ...config, enabled: true };
  if (config?.enabled && config.defaultMethod && !config.models) {
    // A single opt-out must not disable models added later.
    const disabled = (config.disabledModels ?? []).filter(id => id !== modelId);
    if (!enabled) disabled.push(modelId);
    if (disabled.length) next.disabledModels = disabled;
    else delete next.disabledModels;
    if (!enabled) return next;
  } else if (!enabled) {
    if (!config || !active) return config;
    // Remember even an implicit header when narrowing a legacy provider.
    const models = (config.models ?? providerModels).filter(id => id !== modelId);
    const methods = { ...config.methods, [modelId]: config.methods?.[modelId] ?? config.defaultMethod ?? 'header' };
    return withSelectedModels({ ...config, methods }, models);
  } else if (!active) {
    delete next.disabledModels;
    next.models = [...(config?.enabled ? config.models ?? [] : []), modelId];
  }
  const methods = { ...config?.methods };
  if (method === (next.defaultMethod ?? 'header')) delete methods[modelId];
  else methods[modelId] = method;
  if (method === 'header' && header) next.header = header;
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
  const next = withMethods(config, methods);
  if (config.disabledModels?.includes(modelId)) {
    next.disabledModels = config.disabledModels.filter(id => id !== modelId);
    if (!next.disabledModels.length) delete next.disabledModels;
  }
  if (!config.models?.includes(modelId)) return next;
  return withSelectedModels(next, config.models.filter(id => id !== modelId));
}

/**
 * Protocol changes must never silently turn a native field into a header.
 * @param {Affinity} config
 * @param {string[]} models
 * @param {readonly Method[]} allowed
 * @returns {Affinity}
 */
export function affinityForProtocol(config, models, allowed) {
  if (config.defaultMethod && !allowed.includes(config.defaultMethod)) {
    // Only explicitly selected, active headers survive a move away from OpenAI.
    const headers = models.filter(id => allowed.includes('header') && modelAffinityEnabled(config, id)
      && config.methods?.[id] === 'header');
    return withSelectedModels({ enabled: true, ...(config.header && { header: config.header }) }, headers);
  }
  if (!allowed.length) return withMethods({ ...config, enabled: false }, {});
  let next = config;
  for (const [id, method] of Object.entries(config.methods ?? {})) {
    if (allowed.includes(method)) continue;
    next = forgetModelAffinity({ ...next, models: next.models ?? models }, id);
  }
  return next;
}
