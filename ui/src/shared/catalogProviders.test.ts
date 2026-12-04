import { describe, expect, it } from 'vitest';
import { findCatalogProviderById } from './catalogProviders';
import { resolveModelTokenLimits } from './modelTokenLimits';
import { parseModelConfig } from '../../../src/model/config/parseModelConfig.js';

describe('catalogProviders maxOutputTokens', () => {
  it.each(['gpt-4.1', 'gpt-4o-2024-11-20', 'vendor/claude-sonnet-4.5', 'claude-sonnet-4-5-20250929', 'unknown-model'])(
    'keeps custom-provider token hints consistent with engine configuration for %s', modelId => {
      const provider = { protocol: 'openai' as const, url: 'https://proxy.test/v1', apiKey: 'test-key', models: { [modelId]: {} } };
      const actual = parseModelConfig({ providers: { proxy: provider } }, { env: {} }).providers.proxy.models[modelId].capabilities;
      expect(resolveModelTokenLimits('proxy', modelId, 'openai')).toEqual({
        maxContextTokens: actual.maxContextTokens, maxOutputTokens: actual.maxOutputTokens,
      });
    },
  );

  it('prefers engine token limits over stale picker hints for a known model', () => {
    expect(resolveModelTokenLimits('proxy', 'gpt-4.1', 'openai', {
      id: 'gpt-4.1', displayName: 'Old picker entry', maxContextTokens: 1000, maxOutputTokens: 500,
    })).toEqual({ maxContextTokens: 1047576, maxOutputTokens: 32768 });
  });
  it('exposes model output caps for settings placeholders', () => {
    const deepseek = findCatalogProviderById('deepseek');
    const openai = findCatalogProviderById('openai');

    expect(deepseek?.models.map((model) => model.id)).toEqual(['deepseek-v4-pro', 'deepseek-v4-flash']);
    expect(deepseek?.models.find((model) => model.id === 'deepseek-v4-pro')?.maxOutputTokens).toBe(384 * 1024);
    expect(deepseek?.models.find((model) => model.id === 'deepseek-v4-flash')?.maxOutputTokens).toBe(384 * 1024);
    expect(openai?.models.find((model) => model.id === 'gpt-4.1-mini')?.maxOutputTokens).toBe(32_768);
    expect(openai?.models.find((model) => model.id === 'o3-mini')?.maxOutputTokens).toBe(100_000);
  });

  it('exposes DashScope and Zhipu providers for settings', () => {
    const dashscope = findCatalogProviderById('dashscope');
    const zhipu = findCatalogProviderById('zhipu');

    expect(dashscope?.protocol).toBe('openai');
    expect(dashscope?.defaultUrl).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1');
    expect(dashscope?.models.find((model) => model.id === 'qwen3.7-plus')?.supportsImage).toBe(true);
    expect(dashscope?.models.find((model) => model.id === 'qwen3.7-max')?.maxContextTokens).toBe(1_000_000);
    expect(dashscope?.models.find((model) => model.id === 'qwen3.6-flash')?.maxOutputTokens).toBe(65_536);
    expect(dashscope?.models.find((model) => model.id === 'qwen-max')?.maxOutputTokens).toBe(2_000);
    expect(dashscope?.models.find((model) => model.id === 'qwen-plus')?.maxContextTokens).toBe(131_072);
    expect(dashscope?.models.find((model) => model.id === 'qwen-turbo')?.maxOutputTokens).toBe(1_500);

    expect(zhipu?.protocol).toBe('openai');
    expect(zhipu?.defaultUrl).toBe('https://api.z.ai/api/paas/v4');
    expect(zhipu?.models.find((model) => model.id === 'glm-5.2')?.maxOutputTokens).toBe(65_536);
    expect(zhipu?.models.find((model) => model.id === 'glm-4.6')?.maxContextTokens).toBe(131_072);
    expect(zhipu?.models.find((model) => model.id === 'glm-4.7')?.maxContextTokens).toBe(200_000);
    expect(zhipu?.models.find((model) => model.id === 'glm-4-plus')?.maxOutputTokens).toBe(8_192);
    expect(zhipu?.models.find((model) => model.id === 'glm-4-flash-250414')?.maxContextTokens).toBe(128_000);
  });

  it('exposes the current Kimi model catalog', () => {
    const moonshot = findCatalogProviderById('moonshot');

    expect(moonshot?.models.map((model) => model.id)).toEqual([
      'kimi-k2.6',
      'kimi-k2.7-code',
      'kimi-k2.7-code-highspeed',
      'kimi-k3',
    ]);
    expect(moonshot?.models[0]?.maxOutputTokens).toBe(8_192);
  });

  it('exposes Ollama as a no-api-key local provider', () => {
    const ollama = findCatalogProviderById('ollama');

    expect(ollama?.protocol).toBe('openai');
    expect(ollama?.defaultUrl).toBe('http://localhost:11434/v1');
    expect(ollama?.requiresApiKey).toBe(false);
    expect(ollama?.models.find((model) => model.id === 'qwen3:0.6b')?.maxContextTokens).toBe(40_960);
    expect(ollama?.models.find((model) => model.id === 'llama3.1:8b')?.maxOutputTokens).toBe(8_192);
  });

  it('exposes OrcaRouter as an OpenAI-compatible gateway provider', () => {
    const orcarouter = findCatalogProviderById('orcarouter');

    expect(orcarouter?.protocol).toBe('openai');
    expect(orcarouter?.defaultUrl).toBe('https://api.orcarouter.ai/v1');
    expect(orcarouter?.modelListUrl).toBe('https://api.orcarouter.ai/v1/models');
    expect(orcarouter?.modelListRequiresApiKey).toBe(true);
    expect(orcarouter?.models.map((model) => model.id)).toEqual([
      'orcarouter/fusion',
      'orcarouter/auto',
      'anthropic/claude-sonnet-4.6',
      'deepseek/deepseek-v4-pro',
      'google/gemini-2.5-pro',
    ]);
  });
});
