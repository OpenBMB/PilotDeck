/** Ignore retired sampling controls from legacy extraBody configuration. */
export function sanitizeProviderBody(body) {
    const { temperature: _retired, ...result } = body;
    const config = result.generationConfig;
    if (config && typeof config === 'object' && !Array.isArray(config)) {
        const { temperature: _retiredGoogle, ...generationConfig } = config;
        result.generationConfig = generationConfig;
    }
    return result;
}
