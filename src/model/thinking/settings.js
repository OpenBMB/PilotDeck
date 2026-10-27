/** Shared by the model config parser and settings UI. No model-name inference. */
export const THINKING_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
export const THINKING_FORMATS = ['provider', 'openai', 'thinking-type', 'qwen-cloud', 'qwen-local', 'anthropic', 'google', 'openrouter', 'server-default'];
export function thinkingFormatsForProtocol(protocol) {
    if (protocol === 'anthropic')
        return ['provider', 'anthropic', 'server-default'];
    if (protocol === 'google')
        return ['provider', 'google', 'server-default'];
    if (protocol === 'openai-responses')
        return ['provider', 'openai', 'server-default'];
    return ['provider', 'openai', 'thinking-type', 'qwen-cloud', 'qwen-local', 'openrouter', 'server-default'];
}
export function parseThinkingSettings(raw, protocol) {
    if (raw === undefined)
        return undefined;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('Model thinking must be an object.');
    const { state = 'default', efforts = [], format = 'provider' } = raw;
    if (state !== 'default' && state !== 'enabled' && state !== 'disabled')
        throw new Error('thinking.state must be default, enabled or disabled.');
    if (!Array.isArray(efforts) || efforts.some(e => !THINKING_EFFORTS.includes(e)))
        throw new Error('thinking.efforts must contain only low, medium, high, xhigh or max.');
    if (!thinkingFormatsForProtocol(protocol).includes(format))
        throw new Error('thinking.format must match the provider protocol.');
    return { state, efforts: THINKING_EFFORTS.filter(e => efforts.includes(e)), format: format };
}
