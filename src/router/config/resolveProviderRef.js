export function parseProviderModelRef(value) {
    const separatorIndex = value.indexOf("/");
    const provider = separatorIndex >= 0 ? value.slice(0, separatorIndex) : "";
    const model = separatorIndex >= 0 ? value.slice(separatorIndex + 1) : "";
    return { id: value, provider, model };
}
export function isValidProviderModelRef(value, modelConfig) {
    const parsed = parseProviderModelRef(value);
    return Boolean(parsed.provider && parsed.model && modelConfig.providers[parsed.provider]?.models[parsed.model]);
}
