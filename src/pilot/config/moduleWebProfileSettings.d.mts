export const SOP_MANAGEMENT_OPERATIONS: readonly [
  'list', 'create', 'get_draft', 'replace_draft', 'validate',
  'publish', 'archive', 'list_versions', 'get_version', 'rollback',
];
export type SopManagementOperation = (typeof SOP_MANAGEMENT_OPERATIONS)[number];
export type ModuleWebProfileSettings = {
  knowledge?: { defaultBaseId?: string; resultLimit?: number };
  sop?: { management: {
    enabled?: boolean;
    endpoint?: string;
    endpointEnv?: string;
    apiKeyEnv?: string;
    credentialId?: string;
    credentialIdEnv?: string;
    agentId?: string;
    agentIdEnv?: string;
    methods?: SopManagementOperation[];
    timeoutMs?: number;
  } };
};
export type ModuleWebProfileDiagnostic = {
  code: 'MODULE_WEB_PROFILE_INVALID' | 'MODULE_WEB_METHODS_FILTERED';
  severity: 'fatal' | 'warning';
  path: string;
  message: string;
  recoverable: boolean;
};
/** Accepts the modules object, not the full config. No credential/environment resolution. */
export function parseModuleWebProfileSettings(modules: unknown): {
  settings: ModuleWebProfileSettings;
  diagnostics: ModuleWebProfileDiagnostic[];
};
