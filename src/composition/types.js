export const MODULE_DOMAIN_IDS = Object.freeze({
    modelProvider: "model", tools: "tools", context: "context", skills: "skills", knowledge: "knowledge",
});
export const MODULE_HTTP_TRANSPORT = "module-http-v2";
export { MODULE_SLOT_CONTRACTS } from "./contracts.js";
export function isDisabledModuleBinding(binding) {
    return binding?.enabled === false;
}
export function isExternalModuleBinding(binding) {
    return binding !== undefined && "implementationId" in binding
        && (binding.transport === MODULE_HTTP_TRANSPORT || binding.transport === "rest-http-v1");
}
export function isExternalAgentLoopBinding(binding) {
    return binding !== undefined && "implementationId" in binding
        && (binding.transport === "module-stdio-v2" || binding.transport === "module-tcp-v2");
}
