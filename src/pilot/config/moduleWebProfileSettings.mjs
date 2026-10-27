export const SOP_MANAGEMENT_OPERATIONS = Object.freeze([
  'list', 'create', 'get_draft', 'replace_draft', 'validate',
  'publish', 'archive', 'list_versions', 'get_version', 'rollback',
]);

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key) && value[key] !== undefined;

/** Parse host Web settings only; never resolve environment values or enable runtime capabilities. */
export function parseModuleWebProfileSettings(modules) {
  const settings = {};
  const diagnostics = [];
  const invalid = (path, message) => diagnostics.push({ code: 'MODULE_WEB_PROFILE_INVALID',
    severity: 'fatal', path, message, recoverable: false });
  const text = (source, key, target, prefix, validate) => {
    if (!own(source, key)) return;
    const path = `${prefix}.${key}`;
    if (typeof source[key] !== 'string' || !source[key].trim()) {
      invalid(path, `${path} must be a non-empty string.`);
      return;
    }
    const value = source[key].trim();
    if (validate && !validate(value)) {
      invalid(path, `${path} has an invalid format.`);
      return;
    }
    target[key] = value;
  };
  const positiveInteger = (source, key, target, prefix) => {
    if (!own(source, key)) return;
    const path = `${prefix}.${key}`;
    if (typeof source[key] !== 'number' || !Number.isInteger(source[key]) || source[key] <= 0) {
      invalid(path, `${path} must be a positive integer.`);
      return;
    }
    target[key] = source[key];
  };
  if (modules === undefined || modules === null) return { settings, diagnostics };
  if (!isRecord(modules)) {
    invalid('modules', 'modules must be an object.');
    return { settings, diagnostics };
  }
  if (isRecord(modules.knowledge)) {
    const knowledge = {};
    text(modules.knowledge, 'defaultBaseId', knowledge, 'modules.knowledge');
    positiveInteger(modules.knowledge, 'resultLimit', knowledge, 'modules.knowledge');
    if (Object.keys(knowledge).length) settings.knowledge = knowledge;
  }
  if (isRecord(modules.sop) && own(modules.sop, 'management')) {
    const prefix = 'modules.sop.management';
    const source = modules.sop.management;
    if (!isRecord(source)) {
      invalid(prefix, `${prefix} must be an object.`);
    } else {
      const management = {};
      if (own(source, 'enabled')) {
        if (typeof source.enabled !== 'boolean') invalid(`${prefix}.enabled`, `${prefix}.enabled must be a boolean.`);
        else management.enabled = source.enabled;
      }
      text(source, 'endpoint', management, prefix, value => {
        try { return ['http:', 'https:'].includes(new URL(value).protocol); }
        catch { return false; }
      });
      for (const key of ['credentialId', 'agentId']) text(source, key, management, prefix);
      for (const key of ['endpointEnv', 'apiKeyEnv', 'credentialIdEnv', 'agentIdEnv']) {
        text(source, key, management, prefix, value => /^[A-Za-z_][A-Za-z0-9_]*$/.test(value));
      }
      positiveInteger(source, 'timeoutMs', management, prefix);
      if (own(source, 'methods')) {
        if (!Array.isArray(source.methods)) {
          invalid(`${prefix}.methods`, `${prefix}.methods must be an array.`);
        } else {
          management.methods = [...new Set(source.methods.filter(value => SOP_MANAGEMENT_OPERATIONS.includes(value)))];
          if (management.methods.length !== source.methods.length) {
            diagnostics.push({ code: 'MODULE_WEB_METHODS_FILTERED', severity: 'warning',
              path: `${prefix}.methods`, message: `${prefix}.methods retains supported unique operations only.`, recoverable: true });
          }
        }
      }
      settings.sop = { management };
    }
  }
  return { settings, diagnostics };
}
