/**
 * UI-side mirror of the provider catalog in `src/model/catalog/providers.ts`.
 * Kept here as a hand-curated subset for the provider picker. Model token
 * limits are resolved against the engine catalog by modelTokenLimits.ts.
 *
 * Keep this in sync with the engine catalog when adding providers/models.
 * Token limits are used as the settings placeholders, so they must match the
 * effective capabilities resolved by the engine.
 */

export type CatalogModel = {
  id: string;
  displayName: string;
  aliases?: string[];
  /** Whether the model accepts image input. Drives the 🖼 indicator in the UI. */
  supportsImage?: boolean;
  /** Context window size (tokens). Drives the placeholder in the max-context-tokens setting. */
  maxContextTokens?: number;
  /** Output cap (tokens). Drives the placeholder in the max-output-tokens setting. */
  maxOutputTokens?: number;
};

export type CatalogProviderProtocol = 'anthropic' | 'openai' | 'openai-responses' | 'google';

export type ModelTokenLimits = {
  maxContextTokens: number;
  maxOutputTokens: number;
};

/** Defaults persisted for newly configured models; mirrors the engine's protocol defaults. */
export const DEFAULT_MODEL_TOKEN_LIMITS: Record<CatalogProviderProtocol, ModelTokenLimits> = {
  anthropic: { maxContextTokens: 262_144, maxOutputTokens: 32_768 },
  openai: { maxContextTokens: 262_144, maxOutputTokens: 32_768 },
  'openai-responses': { maxContextTokens: 262_144, maxOutputTokens: 32_768 },
  google: { maxContextTokens: 262_144, maxOutputTokens: 32_768 },
};

export type CatalogProvider = {
  id: string;
  displayName: string;
  protocol: CatalogProviderProtocol;
  defaultUrl: string;
  /** Environment variable used when apiKey is omitted from the config. */
  apiKeyEnvVar?: string;
  modelListUrl?: string;
  /** The provider rejects model-list requests until an API key is supplied. */
  modelListRequiresApiKey?: boolean;
  requiresApiKey?: boolean;
  models: CatalogModel[];
};

export const CATALOG_PROVIDERS: CatalogProvider[] = [
  {
    id: 'anthropic',
    displayName: 'Anthropic',
    protocol: 'anthropic',
    defaultUrl: 'https://api.anthropic.com',
    apiKeyEnvVar: 'ANTHROPIC_API_KEY',
    models: [
      { id: 'claude-sonnet-4.6', displayName: 'Claude Sonnet 4.6', aliases: ['claude-sonnet-4-6'], supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 128000 },
      { id: 'claude-opus-4-20250514', displayName: 'Claude Opus 4', aliases: ['claude-opus-4', 'claude-opus-4.6'], supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 32768 },
      { id: 'claude-sonnet-4-20250514', displayName: 'Claude Sonnet 4', aliases: ['claude-sonnet-4'], supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 16384 },
      { id: 'claude-sonnet-4-5-20250929', displayName: 'Claude Sonnet 4.5', aliases: ['claude-sonnet-4.5', 'claude-3-5-sonnet-20250929'], supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 8192 },
      { id: 'claude-haiku-3-5-20241022', displayName: 'Claude 3.5 Haiku', aliases: ['claude-3-5-haiku', 'claude-3.5-haiku', 'claude-haiku-3.5'], supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 8192 },
    ],
  },
  {
    id: 'openai',
    displayName: 'OpenAI',
    protocol: 'openai',
    defaultUrl: 'https://api.openai.com/v1',
    apiKeyEnvVar: 'OPENAI_API_KEY',
    models: [
      { id: 'gpt-4.1', displayName: 'GPT-4.1', supportsImage: true, maxContextTokens: 1047576, maxOutputTokens: 32768 },
      { id: 'gpt-4.1-mini', displayName: 'GPT-4.1 Mini', supportsImage: true, maxContextTokens: 1047576, maxOutputTokens: 32768 },
      { id: 'gpt-4o', displayName: 'GPT-4o', supportsImage: true, maxContextTokens: 128000, maxOutputTokens: 16384 },
      { id: 'gpt-4o-mini', displayName: 'GPT-4o Mini', supportsImage: true, maxContextTokens: 128000, maxOutputTokens: 16384 },
      { id: 'o3', displayName: 'o3', supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 100000 },
      { id: 'o3-mini', displayName: 'o3 Mini', maxContextTokens: 200000, maxOutputTokens: 100000 },
    ],
  },
  {
    id: 'openai-responses',
    displayName: 'OpenAI (Responses API)',
    protocol: 'openai-responses',
    defaultUrl: 'https://api.openai.com/v1',
    apiKeyEnvVar: 'OPENAI_API_KEY',
    models: [
      { id: 'gpt-4.1', displayName: 'GPT-4.1', supportsImage: true, maxContextTokens: 1047576, maxOutputTokens: 32768 },
      { id: 'gpt-4.1-mini', displayName: 'GPT-4.1 Mini', supportsImage: true, maxContextTokens: 1047576, maxOutputTokens: 32768 },
      { id: 'gpt-4o', displayName: 'GPT-4o', supportsImage: true, maxContextTokens: 128000, maxOutputTokens: 16384 },
      { id: 'gpt-4o-mini', displayName: 'GPT-4o Mini', supportsImage: true, maxContextTokens: 128000, maxOutputTokens: 16384 },
      { id: 'o3', displayName: 'o3', supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 100000 },
      { id: 'o3-mini', displayName: 'o3 Mini', maxContextTokens: 200000, maxOutputTokens: 100000 },
    ],
  },
  {
    id: 'dashscope',
    displayName: '阿里云百炼 (DashScope)',
    protocol: 'openai',
    defaultUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKeyEnvVar: 'DASHSCOPE_API_KEY',
    models: [
      { id: 'qwen3.7-max', displayName: 'Qwen3.7 Max', maxContextTokens: 1000000, maxOutputTokens: 65536 },
      { id: 'qwen3.7-plus', displayName: 'Qwen3.7 Plus', supportsImage: true, maxContextTokens: 1000000, maxOutputTokens: 65536 },
      { id: 'qwen3.6-flash', displayName: 'Qwen3.6 Flash', maxContextTokens: 1000000, maxOutputTokens: 65536 },
      { id: 'qwen-max', displayName: 'Qwen Max', aliases: ['qwen-max-latest'], maxContextTokens: 131072, maxOutputTokens: 2000 },
      { id: 'qwen-plus', displayName: 'Qwen Plus', aliases: ['qwen-plus-latest'], maxContextTokens: 131072, maxOutputTokens: 2000 },
      { id: 'qwen-turbo', displayName: 'Qwen Turbo', aliases: ['qwen-turbo-latest'], maxContextTokens: 131072, maxOutputTokens: 1500 },
    ],
  },
  {
    id: 'deepseek',
    displayName: 'DeepSeek',
    protocol: 'openai',
    defaultUrl: 'https://api.deepseek.com/v1',
    apiKeyEnvVar: 'DEEPSEEK_API_KEY',
    modelListUrl: 'https://api.deepseek.com/models',
    modelListRequiresApiKey: true,
    models: [
      { id: 'deepseek-v4-pro', displayName: 'DeepSeek V4 Pro', maxContextTokens: 1048576, maxOutputTokens: 393216 },
      { id: 'deepseek-v4-flash', displayName: 'DeepSeek V4 Flash', maxContextTokens: 1048576, maxOutputTokens: 393216 },
    ],
  },
  {
    id: 'google',
    displayName: 'Google AI (Gemini)',
    protocol: 'google',
    defaultUrl: 'https://generativelanguage.googleapis.com',
    apiKeyEnvVar: 'GEMINI_API_KEY',
    models: [
      { id: 'gemini-3.1-pro-preview', displayName: 'Gemini 3.1 Pro Preview', supportsImage: true, maxContextTokens: 1048576, maxOutputTokens: 65536 },
      { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportsImage: true, maxContextTokens: 1048576, maxOutputTokens: 65536 },
      { id: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', supportsImage: true, maxContextTokens: 1048576, maxOutputTokens: 65536 },
      { id: 'gemini-2.0-flash', displayName: 'Gemini 2.0 Flash', aliases: ['gemini-2.0-flash-001'], supportsImage: true, maxContextTokens: 1048576, maxOutputTokens: 65536 },
    ],
  },
  {
    id: 'openrouter',
    displayName: 'OpenRouter',
    protocol: 'openai',
    defaultUrl: 'https://openrouter.ai/api/v1',
    apiKeyEnvVar: 'OPENROUTER_API_KEY',
    models: [
      { id: 'anthropic/claude-sonnet-4.6', displayName: 'Claude Sonnet 4.6', supportsImage: true, maxContextTokens: 200000, maxOutputTokens: 128000 },
      { id: 'google/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', supportsImage: true, maxContextTokens: 1048576, maxOutputTokens: 65536 },
      { id: 'deepseek/deepseek-v4-flash', displayName: 'DeepSeek V4 Flash', maxContextTokens: 1048576, maxOutputTokens: 393216 },
      { id: 'moonshotai/kimi-k2.6', displayName: 'Kimi K2.6', supportsImage: true, maxContextTokens: 262144, maxOutputTokens: 8192 },
    ],
  },
  {
    id: 'ollama',
    displayName: 'Ollama',
    protocol: 'openai',
    defaultUrl: 'http://localhost:11434/v1',
    requiresApiKey: false,
    models: [
      { id: 'qwen3:0.6b', displayName: 'Qwen3 0.6B (Ollama)', maxContextTokens: 40960, maxOutputTokens: 8192 },
      { id: 'qwen3:8b', displayName: 'Qwen3 8B (Ollama)', maxContextTokens: 40960, maxOutputTokens: 8192 },
      { id: 'llama3.1:8b', displayName: 'Llama 3.1 8B (Ollama)', maxContextTokens: 131072, maxOutputTokens: 8192 },
    ],
  },
  {
    id: 'minimax',
    displayName: 'MiniMax',
    protocol: 'openai',
    defaultUrl: 'https://api.minimax.io/v1',
    apiKeyEnvVar: 'MINIMAX_API_KEY',
    models: [
      { id: 'MiniMax-M3.1-Flash', displayName: 'MiniMax M3.1 Flash', supportsImage: true, maxContextTokens: 1000000, maxOutputTokens: 524288 },
      { id: 'MiniMax-M3', displayName: 'MiniMax M3', supportsImage: true, maxContextTokens: 1000000 },
      { id: 'MiniMax-M4', displayName: 'MiniMax M4', supportsImage: true, maxContextTokens: 1000000, maxOutputTokens: 262144 },
    ],
  },
  {
    id: 'moonshot',
    displayName: 'Moonshot AI (Kimi)',
    protocol: 'openai',
    defaultUrl: 'https://api.moonshot.cn/v1',
    apiKeyEnvVar: 'MOONSHOT_API_KEY',
    modelListRequiresApiKey: true,
    models: [
      { id: 'kimi-k2.6', displayName: 'Kimi K2.6', aliases: ['moonshotai/kimi-k2.6'], supportsImage: true, maxContextTokens: 262144, maxOutputTokens: 8192 },
      { id: 'kimi-k2.7-code', displayName: 'Kimi K2.7 Code', aliases: ['moonshotai/kimi-k2.7-code'], maxContextTokens: 262144, maxOutputTokens: 8192 },
      { id: 'kimi-k2.7-code-highspeed', displayName: 'Kimi K2.7 Code Highspeed', aliases: ['moonshotai/kimi-k2.7-code-highspeed'], maxContextTokens: 262144, maxOutputTokens: 8192 },
      { id: 'kimi-k3', displayName: 'Kimi K3', aliases: ['moonshotai/kimi-k3'], maxContextTokens: 262144, maxOutputTokens: 8192 },
    ],
  },
  {
    id: 'volc_ark',
    displayName: '火山方舟 (Volcano Ark)',
    protocol: 'openai',
    defaultUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    apiKeyEnvVar: 'VOLC_ARK_API_KEY',
    models: [
      { id: 'doubao-1.5-pro-256k', displayName: 'Doubao 1.5 Pro 256K', supportsImage: true, maxContextTokens: 262144, maxOutputTokens: 16384 },
      { id: 'doubao-1.5-pro', displayName: 'Doubao 1.5 Pro', supportsImage: true, maxContextTokens: 131072, maxOutputTokens: 16384 },
      { id: 'doubao-1.5-lite-128k', displayName: 'Doubao 1.5 Lite 128K', maxContextTokens: 131072, maxOutputTokens: 8192 },
      { id: 'doubao-1.5-lite', displayName: 'Doubao 1.5 Lite', maxContextTokens: 32768, maxOutputTokens: 8192 },
      { id: 'deepseek-r1', displayName: 'DeepSeek R1 (Volc)', maxContextTokens: 65536, maxOutputTokens: 16384 },
    ],
  },
  {
    id: 'zhipu',
    displayName: '智谱 Z.AI',
    protocol: 'openai',
    defaultUrl: 'https://api.z.ai/api/paas/v4',
    apiKeyEnvVar: 'ZAI_API_KEY',
    models: [
      { id: 'glm-5.2', displayName: 'GLM-5.2', maxContextTokens: 131072, maxOutputTokens: 65536 },
      { id: 'glm-5.1', displayName: 'GLM-5.1', maxContextTokens: 131072, maxOutputTokens: 65536 },
      { id: 'glm-5-turbo', displayName: 'GLM-5 Turbo', maxContextTokens: 131072, maxOutputTokens: 65536 },
      { id: 'glm-4.6', displayName: 'GLM-4.6', maxContextTokens: 131072, maxOutputTokens: 65536 },
      { id: 'glm-4.7', displayName: 'GLM-4.7', maxContextTokens: 200000, maxOutputTokens: 131072 },
      { id: 'glm-4.7-flashx', displayName: 'GLM-4.7 FlashX', maxContextTokens: 200000, maxOutputTokens: 131072 },
      { id: 'glm-4.7-flash', displayName: 'GLM-4.7 Flash', maxContextTokens: 200000, maxOutputTokens: 131072 },
      { id: 'glm-4-plus', displayName: 'GLM-4 Plus', maxContextTokens: 128000, maxOutputTokens: 8192 },
      { id: 'glm-4-air-250414', displayName: 'GLM-4 Air 250414', maxContextTokens: 128000, maxOutputTokens: 8192 },
      { id: 'glm-4-airx', displayName: 'GLM-4 AirX', maxContextTokens: 128000, maxOutputTokens: 8192 },
      { id: 'glm-4-flashx-250414', displayName: 'GLM-4 FlashX 250414', maxContextTokens: 128000, maxOutputTokens: 8192 },
      { id: 'glm-4-flash-250414', displayName: 'GLM-4 Flash 250414', maxContextTokens: 128000, maxOutputTokens: 8192 },
    ],
  },
];

// This filters suggestions only. Saved and manually entered model IDs remain valid.
export function filterMiniMaxModelChoices<T extends { id: string }>(models: T[], providerId?: string): T[] {
  const direct = providerId === 'minimax';
  const openrouter = providerId === 'openrouter';
  if (!direct && !openrouter) return models;
  const current = direct
    ? ['MiniMax-M3.1-Flash', 'MiniMax-M3', 'MiniMax-M4']
    : ['minimax/minimax-m3.1-flash:free', 'minimax/minimax-m3', 'minimax/minimax-m4'];
  const textModel = direct
    ? /^(minimax-(m\d|text-|vl-|01(?:$|:))|abab)/i
    : /^minimax\/(minimax-(m\d|text-|vl-|01(?:$|:))|abab)/i;
  const allowed = new Set(current.map((id) => id.toLowerCase()));
  const filtered = models.filter((model) => !textModel.test(model.id) || allowed.has(model.id.toLowerCase()));
  // Reorder only the MiniMax slots, keeping unrelated entries in place.
  const ordered = filtered.filter((model) => allowed.has(model.id.toLowerCase()))
    .sort((a, b) => current.map((id) => id.toLowerCase()).indexOf(a.id.toLowerCase())
      - current.map((id) => id.toLowerCase()).indexOf(b.id.toLowerCase()));
  let index = 0;
  return filtered.map((model) => allowed.has(model.id.toLowerCase()) ? ordered[index++] : model);
}

export function preserveMiniMaxSelection(current: string, providerId?: string): boolean {
  return Boolean(current) && (providerId === 'minimax' || /^minimax\//i.test(current));
}

export function findCatalogProviderById(id: string): CatalogProvider | undefined {
  return CATALOG_PROVIDERS.find((p) => p.id === id);
}

export function findCatalogProviderByUrl(url: string): CatalogProvider | undefined {
  return CATALOG_PROVIDERS.find((p) => p.defaultUrl === url);
}
