export { HttpModuleClient, type ModuleCallInput } from "./HttpModuleClient.js";
export { readSelectedPortAssembly, type SelectedPortAssembly } from "./portAssembly.js";
export {
  assembleModules,
  validateModuleAssembly,
  type ModuleAssemblyRecord,
  type ModuleAssemblyDefinition,
  type ModuleAssemblyInstance,
  type ModuleAssemblyScope,
  type ModuleAssemblyPort,
  type ModuleAssemblyDependency,
  type ModuleAssemblyCapability,
} from "./moduleAssembly.js";
export {
  composeToolPorts,
  createRuntimeModulePorts,
  type ResolvedRuntimeModulePorts,
  type RuntimeModuleBindings,
} from "./runtimePorts.js";
export {
  createKnowledgeModulePort,
  createKnowledgeQueryTool,
  createSkillManagementPort,
  createSkillModulePort,
  type KnowledgeModulePort,
  type SkillManagementPort,
  type SkillModulePort,
} from "./domainPorts.js";
export { supportedContract, supportedMethods, validateExternalContract } from "./registry.js";
export {
  MODULE_HTTP_TRANSPORT,
  MODULE_DOMAIN_IDS,
  MODULE_SLOT_CONTRACTS,
  isDisabledModuleBinding,
  isExternalAgentLoopBinding,
  isExternalModuleBinding,
  type ComposableModuleSlot,
  type CoreModuleBinding,
  type DisabledModuleBinding,
  type ExternalModuleBinding,
  type ExternalAgentLoopBinding,
  type ExternalToolDescriptor,
  type ModuleDeployment,
  type ModulePortSelection,
  type NativeModuleBinding,
} from "./types.js";
