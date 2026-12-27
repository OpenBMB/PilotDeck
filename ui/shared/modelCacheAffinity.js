/** @typedef {import('../../src/model/cache/CacheAffinity.js').CacheAffinityConfig} Affinity */

/**
 * @param {Affinity | undefined} config
 * @param {string} modelId
 */
export function modelAffinityEnabled(config, modelId) {
  return config?.enabled === true
    && (config.models === undefined || (Array.isArray(config.models) && config.models.includes(modelId)));
}

/**
 * Keep the provider header, but never reactivate other models from a disabled list.
 * Only narrow a provider-wide opt-in when a user explicitly switches a model off.
 * @param {Affinity | undefined} config
 * @param {string[]} providerModels
 * @param {string} modelId
 * @param {boolean} enabled
 * @returns {Affinity | undefined}
 */
export function setModelAffinity(config, providerModels, modelId, enabled) {
  if (modelAffinityEnabled(config, modelId) === enabled) return config;
  if (!enabled) {
    const models = config?.models ?? providerModels;
    return forgetModelAffinity({ ...config, enabled: true, models }, modelId);
  }
  const selected = config?.enabled && Array.isArray(config.models) ? config.models : [];
  return { ...config, enabled: true, models: [...selected, modelId] };
}

/**
 * @param {Affinity | undefined} config
 * @param {string} modelId
 * @returns {Affinity | undefined}
 */
export function forgetModelAffinity(config, modelId) {
  if (!Array.isArray(config?.models) || !config.models.includes(modelId)) return config;
  const models = config.models.filter(id => id !== modelId);
  if (models.length) return { ...config, models };
  // An empty list is invalid and omitting the list while enabled would opt in every model.
  return { enabled: false, ...(config.header && { header: config.header }) };
}
