import express from 'express';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { validatePilotDeckConfig } from '../services/pilotdeckConfig.js';
import { rewriteModelReferences } from '../services/modelReferences.js';
import { resolveWebSearchConfig, updateWebSearchProviderConfig } from '../../../src/pilot/config/webSearchConfig.js';
import { webSearchConfigForProvider } from '../../src/components/settings/view/agentSearch/utils/webSearchConfig.ts';

const nativeFetch = globalThis.fetch;
const tempDirs = [];
const configServers = [];

it('gets scoped permission choices from the gateway and reports a disconnected host', async () => {
  const catalog = { tools: ['read_file'], agents: [], mcp: [], suggestions: { bash: [], terminal: [], domains: [] } };
  const getPermissionCatalog = vi.fn().mockResolvedValueOnce(catalog).mockRejectedValueOnce(new Error('offline'));
  const { requestStatus } = await createConfigApp({ getPermissionCatalog });
  expect((await requestStatus('/api/config/permission-catalog?projectKey=%2Fwork%20files')).body).toEqual(catalog);
  expect(getPermissionCatalog).toHaveBeenCalledWith('/work files');
  expect((await requestStatus('/api/config/permission-catalog')).status).toBe(503);
});

it('returns Python capability from the executing Gateway and handles disconnected hosts', async () => {
  const status = { enabled: true, state: 'ready', version: '3.12.16', executable: '/execution-host/python', packages: { numpy: '2' } };
  const pythonStatus = vi.fn().mockResolvedValueOnce(status).mockRejectedValueOnce(new Error('offline'));
  const { requestStatus } = await createConfigApp({ pythonStatus });
  expect((await requestStatus('/api/config/python-runtime')).body).toEqual(status);
  expect(pythonStatus).toHaveBeenLastCalledWith({ initialize: false });
  expect((await requestStatus('/api/config/python-runtime')).status).toBe(503);
});

it('performs a full Python check only on explicit POST and reports Gateway Git', async () => {
  const pythonStatus = vi.fn().mockResolvedValue({ enabled: true, state: 'ready' });
  const git = { state: 'ready', source: 'bundled', executable: '/host/git', version: '2.51.2' };
  const gitStatus = vi.fn().mockResolvedValue(git);
  const { requestStatus } = await createConfigApp({ pythonStatus, gitStatus });
  expect((await requestStatus('/api/config/python-runtime/check', { method: 'POST' })).status).toBe(200);
  expect(pythonStatus).toHaveBeenLastCalledWith();
  expect((await requestStatus('/api/config/git-runtime')).body).toEqual(git);
  expect(gitStatus).toHaveBeenCalledTimes(1);
});

it('normalizes the Python preference to true and rejects non-boolean values', () => {
  expect(validatePilotDeckConfig({}).config.runtime.python.enabled).toBe(true);
  expect(validatePilotDeckConfig({ runtime: { python: { enabled: false } } }).config.runtime.python.enabled).toBe(false);
  for (const runtime of [null, false, { python: null }, { python: { enabled: 'false' } }]) {
    expect(validatePilotDeckConfig({ runtime }).errors).toContain('runtime.python.enabled must be a boolean');
  }
});

afterEach(async () => {
  // Drain requests before resetting the route mocks or deleting their config.
  await Promise.all(configServers.splice(0).map(server => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  })));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock('child_process');
  vi.doUnmock('../services/modelConnectionProbe.js');
  vi.resetModules();
  delete process.env.PILOT_HOME;
  delete process.env.PILOTDECK_CONFIG_PATH;
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('pilotdeck config model validation', () => {
  it('rejects an agent model missing from an existing provider', () => {
    const validation = validatePilotDeckConfig({
      agent: { model: 'ollama/missing' },
      model: { providers: { ollama: { protocol: 'openai', url: 'http://localhost:11434/v1', models: { known: {} } } } },
    });
    expect(validation.valid).toBe(false);
    expect(validation.errors.join('\n')).toContain('agent.model="ollama/missing"');
  });
});

describe('config provider credential availability', () => {
  it('reports only environment-backed catalog credentials without exposing their values', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'secret-for-test');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/provider');

    expect(response.status).toBe(200);
    expect(response.body.environmentCredentialProviderIds).toContain('deepseek');
    expect(response.body.environmentCredentialProviderIds).not.toContain('openrouter');
    expect(JSON.stringify(response.body)).not.toContain('secret-for-test');
  });
});

describe('config test-connection route', () => {
  it.each(['legacy', 'versioned'])('keeps probing images when %s text succeeds at a fallback outside the catalog endpoint', async (route) => {
    const fetch = vi.fn(async (url, init) => String(url).includes('/v1/')
      ? jsonResponse({ error: { message: 'not found' } }, { ok: false, status: 404 })
      : jsonResponse(openaiReply(init)));
    vi.stubGlobal('fetch', fetch);
    const { request } = await createConfigApp();
    const legacy = route === 'legacy';
    const data = await request(legacy ? '/api/config/test-connection' : '/api/config/test-connections', {
      method: 'POST', body: JSON.stringify(legacy
        ? { providerId: 'deepseek', providerType: 'openai', baseUrl: 'https://api.deepseek.com', apiKey: 'key', model: 'deepseek-v4-pro' }
        : { providerId: 'deepseek', protocol: 'openai', endpoint: 'https://api.deepseek.com', apiKey: 'key', models: ['deepseek-v4-pro'], retryPolicy: { maxRetries: 0 } }),
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(hasImagePayload(fetch.mock.calls[2][1])).toBe(true);
    expect(legacy ? data.supportsImage : data.models[0].imageInput).toBe(legacy ? true : 'supported');
  });

  for (const [label, providerId, baseUrl, model, catalogSupport] of [
    ['official text-only model', 'deepseek', 'https://api.deepseek.com/v1', 'deepseek-v4-pro', false],
    ['official root endpoint', 'deepseek', 'https://api.deepseek.com/', 'deepseek-v4-pro', false],
    ['official full endpoint', 'deepseek', 'https://api.deepseek.com/v1/chat/completions', 'deepseek-v4-pro', false],
    ['custom endpoint under an official provider ID', 'deepseek', 'https://proxy.example/v1', 'deepseek-v4-pro', null],
    ['custom path on the official origin', 'deepseek', 'https://api.deepseek.com/proxy/v1', 'deepseek-v4-pro', null],
    ['custom provider with an official model name', 'my-provider', 'https://api.deepseek.com/v1', 'deepseek-v4-pro', null],
    ['model belonging to another provider', 'openai', 'https://api.openai.com/v1', 'deepseek-v4-pro', null],
    ['unknown model', 'deepseek', 'https://api.deepseek.com/v1', 'custom-model', null],
    ['vision model', 'openai', 'https://api.openai.com/v1', 'gpt-4.1', true],
  ]) {
    it.each(['legacy', 'versioned'])('scopes catalog capabilities for %s: ' + label, async (route) => {
      const fetch = vi.fn(async (_url, init) => jsonResponse({
        choices: [{ message: { content: hasImagePayload(init) ? 'I cannot tell.' : '1' } }],
      }));
      vi.stubGlobal('fetch', fetch);
      const { request } = await createConfigApp();
      const legacy = route === 'legacy';
      const data = await request(legacy ? '/api/config/test-connection' : '/api/config/test-connections', {
        method: 'POST', body: JSON.stringify(legacy
          ? { providerId, providerType: 'openai', baseUrl, apiKey: 'key', model }
          : { providerId, protocol: 'openai', endpoint: baseUrl, apiKey: 'key', models: [model], retryPolicy: { maxRetries: 0 } }),
      });
      const skipImage = legacy ? catalogSupport !== null : catalogSupport === false;
      expect(fetch).toHaveBeenCalledTimes(skipImage ? 1 : 2);
      expect(hasImagePayload(fetch.mock.calls[0][1])).toBe(false);
      if (!skipImage) expect(hasImagePayload(fetch.mock.calls[1][1])).toBe(true);
      if (legacy) {
        expect(data).toMatchObject({ ok: true, supportsImage: catalogSupport, imageCheckSource: skipImage ? 'catalog' : 'probe' });
      } else {
        expect(data).toMatchObject({
          status: skipImage ? 'passed' : 'manual_input_required',
          manualInputRequired: !skipImage,
          models: [{ modelId: model, textInput: 'supported', imageInput: skipImage ? 'unsupported' : 'unknown' }],
        });
      }
    });
  }

  it('uses protocol-versioned chat completions when the root base URL works', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.supportsImage).toBe(true);
    expect(data.imageCheckSource).toBe('probe');
    expect(data.imageSupport).toMatchObject({ status: 'supported', supported: true });
    expect(calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/v1/chat/completions',
    ]);
  });

  it('allows enough completion tokens for reasoning models to return chat text', async () => {
    const requestBodies = [];
    vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
      requestBodies.push(JSON.parse(options.body));
      return jsonResponse(openaiReply(options));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.moonshot.cn/v1',
        apiKey: 'sk-test',
        model: 'kimi-k3',
      }),
    });

    expect(data.ok).toBe(true);
    expect(requestBodies[0]).toMatchObject({
      model: 'kimi-k3',
      max_tokens: 4096,
      messages: [{ role: 'user', content: 'Reply exactly: 1' }],
    });
  });

  it('falls back to unversioned chat completions when protocol-versioned probing misses', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      if (String(url) === 'https://api.openai.com/v1/chat/completions') {
        return jsonResponse({ error: { message: 'not found' } }, { ok: false, status: 404, statusText: 'Not Found' });
      }
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/chat/completions',
      'https://api.openai.com/chat/completions',
    ]);
  });

  it('falls back to unversioned chat completions when protocol-versioned probing returns unexpected JSON', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      const body = init?.body ? JSON.parse(init.body) : {};
      const hasImage = JSON.stringify(body).includes('image_url');
      if (String(url) === 'https://api.openai.com/v1/chat/completions') {
        return jsonResponse({ ok: true });
      }
      if (hasImage) {
        return jsonResponse({ choices: [{ message: { content: 'red' } }] });
      }
      return jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.supportsImage).toBe(true);
    expect(calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/chat/completions',
      'https://api.openai.com/chat/completions',
    ]);
  });

  it('returns supportsImage false when the validated endpoint rejects image input', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      const body = init?.body ? JSON.parse(init.body) : {};
      const hasImage = JSON.stringify(body).includes('image_url');
      if (hasImage) {
        return jsonResponse(
          { error: { message: 'image input not supported' } },
          { ok: false, status: 400, statusText: 'Bad Request' },
        );
      }
      return jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.supportsImage).toBe(false);
    expect(data.imageCheckSource).toBe('probe');
    expect(data.imageSupport).toMatchObject({
      status: 'unsupported',
      supported: false,
      reasonCode: 'explicit_unsupported',
    });
    expect(calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/v1/chat/completions',
    ]);
  });

  it('falls back to unversioned messages for Anthropic when protocol-versioned probing returns unexpected JSON', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      if (String(url) === 'https://api.anthropic.com/v1/messages') {
        return jsonResponse({ ok: true });
      }
      const text = hasImagePayload(init) ? 'red' : 'ok';
      return jsonResponse({ type: 'message', content: [{ type: 'text', text }] });
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'anthropic',
        baseUrl: 'https://api.anthropic.com',
        apiKey: 'sk-test',
        model: 'claude-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(calls).toEqual([
      'https://api.anthropic.com/v1/messages',
      'https://api.anthropic.com/messages',
      'https://api.anthropic.com/messages',
    ]);
  });

  it('falls back to unversioned Gemini endpoint when protocol-versioned probing returns unexpected JSON', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      if (String(url) === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent') {
        return jsonResponse({ ok: true });
      }
      const text = hasImagePayload(init) ? 'red' : 'ok';
      return jsonResponse({ candidates: [{ content: { parts: [{ text }] } }] });
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'google',
        baseUrl: 'https://generativelanguage.googleapis.com',
        apiKey: 'sk-test',
        model: 'gemini-pro',
      }),
    });

    expect(data.ok).toBe(true);
    expect(calls).toEqual([
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent',
      'https://generativelanguage.googleapis.com/models/gemini-pro:generateContent',
      'https://generativelanguage.googleapis.com/models/gemini-pro:generateContent',
    ]);
  });

  it('does not duplicate existing version paths', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/v1/chat/completions',
    ]);
  });

  it('accepts full OpenAI-compatible endpoint URLs', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com/v1/chat/completions',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
    expect(calls).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://api.openai.com/v1/chat/completions',
    ]);
  });

  it('fails when the provider returns no chat text or reasoning output', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ choices: [{ message: { content: '' } }] })));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(false);
    expect(data.error).toContain('did not produce any chat text');
  });

  it('does not treat reasoning without a final answer as a completed probe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      choices: [{ message: { content: '', reasoning_content: 'Brief reasoning' } }],
    })));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.moonshot.cn/v1',
        apiKey: 'sk-test',
        model: 'kimi-k3',
      }),
    });

    expect(data.ok).toBe(false);
    expect(data.error).toContain('did not produce any chat text');
  });

  it('accepts Responses API output_text content parts', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => jsonResponse({
      object: 'response',
      output: [{
        type: 'message',
        content: [{ type: 'output_text', output_text: hasImagePayload(init) ? 'red' : 'ok' }],
      }],
    })));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai-responses',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-test',
        model: 'gpt-test',
      }),
    });

    expect(data.ok).toBe(true);
  });

  it('allows Ollama connection tests without an API key', async () => {
    const calls = [];
    const authHeaders = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      authHeaders.push(init?.headers?.Authorization ?? init?.headers?.authorization);
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'ollama',
        providerType: 'openai',
        baseUrl: 'http://localhost:11434/v1',
        apiKey: '',
        model: 'qwen3:0.6b',
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.supportsImage).toBe(false);
    expect(data.imageCheckSource).toBe('catalog');
    expect(calls).toEqual([
      'http://localhost:11434/v1/chat/completions',
    ]);
    expect(authHeaders).toEqual([undefined]);
  });

  it('reads image support from the built-in catalog without probing images', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'openai',
        providerType: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-test',
        model: 'gpt-4.1',
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.supportsImage).toBe(true);
    expect(data.imageCheckSource).toBe('catalog');
    expect(calls).toEqual(['https://api.openai.com/v1/chat/completions']);
  });

  it('skips the image probe when skipImage is set after a manual update', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push(String(url));
      return jsonResponse(openaiReply(init));
    }));

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerType: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-test',
        model: 'custom-model',
        skipImage: true,
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.supportsImage).toBeNull();
    expect(data.imageCheckSource).toBeNull();
    expect(calls).toEqual(['https://api.openai.com/v1/chat/completions']);
  });

  it('does not reuse a masked saved key after the endpoint changes', async () => {
    vi.stubGlobal('fetch', vi.fn());
    const { requestStatus } = await createConfigApp({
      config: {
        model: {
          providers: {
            openai: {
              protocol: 'openai',
              url: 'https://api.openai.com/v1',
              apiKey: 'saved-secret',
              models: {},
            },
          },
        },
      },
    });

    const response = await requestStatus('/api/config/test-connection', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'openai',
        providerType: 'openai',
        baseUrl: 'https://proxy.example/v1',
        apiKey: '********',
        model: 'gpt-test',
      }),
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('CREDENTIAL_SCOPE_MISMATCH');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('config model-list route', () => {
  beforeEach(() => {
    const home = mkdtempSync(join(tmpdir(), 'pilotdeck-model-metadata-'));
    tempDirs.push(home);
    vi.stubEnv('PILOT_HOME', home);
  });

  it('shares provider limits with runtime and serves cached limits when discovery fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ data: [{ id: 'deepseek-flash', context_window: 1048576, max_output_tokens: 393216 }] })));
    const { requestStatus, writePilotDeckConfig } = await createConfigApp();
    const input = { providerId: 'deepseek', providerType: 'openai', baseUrl: 'https://api.deepseek.com/models', apiKey: 'dummy' };
    const listed = await requestStatus('/api/config/models', { method: 'POST', body: JSON.stringify(input) });
    expect(listed.body.models[0]).toMatchObject({ maxContextTokens: 1048576, maxOutputTokens: 393216 });
    const { parseModelConfig } = await import('../../../src/model/config/parseModelConfig.js');
    expect(parseModelConfig({ providers: { deepseek: { apiKey: 'dummy', models: { 'deepseek-flash': {} } } } }).providers.deepseek.models['deepseek-flash'].capabilities.maxContextTokens).toBe(1048576);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const settings = await requestStatus('/api/config/model-limits', { method: 'POST', body: JSON.stringify({ ...input, baseUrl: 'https://api.deepseek.com/v1', modelId: 'deepseek-flash' }) });
    expect(settings.body.limits).toEqual({ maxContextTokens: { value: 1048576, source: 'provider' }, maxOutputTokens: { value: 393216, source: 'provider' } });
    expect(settings.body.warning).toBeTruthy();
    expect(writePilotDeckConfig).not.toHaveBeenCalled();
  });

  it('looks up only the opened Ollama model using show', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push([String(url), init.method, JSON.parse(init.body)]);
      return jsonResponse({ parameters: 'num_ctx 8192', model_info: { 'llama.context_length': 131072 } });
    }));
    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/model-limits', { method: 'POST', body: JSON.stringify({ providerId: 'ollama', providerType: 'openai', baseUrl: 'http://localhost:11434/v1', modelId: 'local' }) });
    expect(response.body.limits).toEqual({ maxContextTokens: { value: 8192, source: 'provider' }, maxOutputTokens: { value: 32768, source: 'protocol' } });
    expect(calls).toEqual([['http://localhost:11434/api/show', 'POST', { model: 'local' }]]);
  });
  it('uses the catalog environment API key fallback', async () => {
    const authHeaders = [];
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-from-env');
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      authHeaders.push(init?.headers?.['x-api-key']);
      return jsonResponse({ data: [{ id: 'claude-sonnet-4.6', display_name: 'Claude Sonnet 4.6' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/models', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'anthropic',
        providerType: 'anthropic',
        baseUrl: 'https://api.anthropic.com',
        apiKey: '',
      }),
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      models: [{ id: 'claude-sonnet-4.6', displayName: 'Claude Sonnet 4.6' }],
    });
    expect(authHeaders).toEqual(['sk-from-env']);
  });

  it('allows a catalog model-list path on the provider origin', async () => {
    const authHeaders = [];
    vi.stubEnv('DEEPSEEK_API_KEY', 'deepseek-from-env');
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      authHeaders.push(new Headers(init?.headers).get('authorization'));
      return jsonResponse({ data: [{ id: 'deepseek-chat' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/models', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'deepseek',
        providerType: 'openai',
        baseUrl: 'https://api.deepseek.com/models',
        apiKey: '',
      }),
    });

    expect(response.status).toBe(200);
    expect(authHeaders).toEqual(['Bearer deepseek-from-env']);
  });

  it('keeps the Responses API protocol when resolving its environment key', async () => {
    const authHeaders = [];
    vi.stubEnv('OPENAI_API_KEY', 'responses-from-env');
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      authHeaders.push(new Headers(init?.headers).get('authorization'));
      return jsonResponse({ data: [{ id: 'gpt-4.1' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/models', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'openai-responses',
        providerType: 'openai-responses',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
      }),
    });

    expect(response.status).toBe(200);
    expect(authHeaders).toEqual(['Bearer responses-from-env']);
  });

  it('does not send a catalog environment key to another origin', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'openai-from-env');
    vi.stubGlobal('fetch', vi.fn());

    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/models', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'openai',
        providerType: 'openai',
        baseUrl: 'https://proxy.example/v1',
        apiKey: '',
      }),
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('CREDENTIAL_SCOPE_MISMATCH');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('preserves a non-JSON upstream authentication error status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ...jsonResponse({}, { ok: false, status: 401, statusText: 'Unauthorized' }),
      text: async () => 'Authentication Fails (governor)',
    })));

    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/models', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'deepseek',
        providerType: 'openai',
        baseUrl: 'https://api.deepseek.com/models',
        apiKey: '',
      }),
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ ok: false, error: 'Authentication Fails (governor)' });
  });
});

describe('config model-pool connection test routes', () => {
  it.each(['retain-provider', 'remove-provider', 'replace-default'])('persists an empty model pool: %s', async (mode) => {
    const provider = { protocol: 'openai', url: 'https://example.test/v1', apiKey: 'key', models: { model: null } };
    const initial = { schemaVersion: 1, agent: { model: 'openai/model' }, model: { providers: { openai: provider } } };
    if (mode === 'replace-default') initial.model.providers.good = structuredClone(provider);
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
    const next = structuredClone(initial);
    next.agent.model = mode === 'replace-default' ? 'good/model' : '';
    if (mode === 'remove-provider') delete next.model.providers.openai;
    else next.model.providers.openai.models = {};
    const saved = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(next) }) });
    expect(saved.status).toBe(200);
    expect(parseYaml(readFileSync(configPath, 'utf8'))).toMatchObject(next);
    // Empty providers keep their connection settings across unrelated saves.
    next.tools = { webSearch: { enabled: false } };
    expect((await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(next) }) })).status).toBe(200);
    expect(parseYaml(readFileSync(configPath, 'utf8')).model.providers).toEqual(next.model.providers);
  });

  it.each([false, true])('atomically recovers a broken default provider, preserving other references: %s', async (hasOtherReference) => {
    const provider = { protocol: 'openai', url: 'https://example.test/v1', apiKey: 'key', models: { model: null } };
    const initial = { schemaVersion: 1, agent: { model: 'openai/model' }, model: { providers: { openai: { ...provider, url: 'aaa' }, good: provider } },
      ...(hasOtherReference ? { memory: { model: 'openai/model' } } : {}) };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
    const before = readFileSync(configPath, 'utf8');
    const next = structuredClone(initial);
    next.agent.model = 'good/model';
    delete next.model.providers.openai;
    const result = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(next) }) });
    expect(result.status).toBe(hasOtherReference ? 409 : 200);
    if (hasOtherReference) expect(readFileSync(configPath, 'utf8')).toBe(before);
    else {
      expect(result.body.validation.valid).toBe(true);
      const saved = parseYaml(readFileSync(configPath, 'utf8'));
      expect(saved).toMatchObject(next);
      expect(saved.model.providers.openai).toBeUndefined();
    }
  });

  it.each(['aaa', 'file:///tmp/model'])('rejects provider URL %s before writing and preserves the working config', async (url) => {
    const initial = { schemaVersion: 1, agent: { model: 'good/model' }, model: { providers: { good: { protocol: 'openai', url: 'https://example.test/v1', apiKey: 'key', models: { model: {} } } } } };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
    const before = readFileSync(configPath, 'utf8');
    const next = structuredClone(initial);
    next.model.providers.bad = { protocol: 'openai', url, apiKey: 'key', models: { bad: {} } };
    const result = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(next) }) });
    expect(result.status).toBe(400);
    expect(readFileSync(configPath, 'utf8')).toBe(before);
  });

  it('tests exactly one existing model without writing any configuration', async () => {
    const probe = vi.fn(async () => ({ok:true}));
    const initial = {schemaVersion:1,agent:{model:'HXAPI/one'},model:{providers:{HXAPI:{protocol:'openai',url:'https://custom.example/v1',apiKey:'key',models:{one:null,two:{}}}}}};
    const raw = stringifyYaml(initial);
    const {request,configPath} = await createDiskConfigApp(raw,{probe});
    const missing = await request('/api/config/connection-test-tasks',{method:'POST',body:JSON.stringify({providerId:'HXAPI',modelId:'missing'})});
    expect(missing.status).toBe(400);expect(probe).not.toHaveBeenCalled();
    const started = await request('/api/config/connection-test-tasks',{method:'POST',body:JSON.stringify({providerId:'HXAPI',modelId:'one'})});
    expect(started.status).toBe(202);
    await vi.waitFor(async()=>{
      const state = await request('/api/config/connection-test-tasks');
      expect(state.body.tasks[0]).toMatchObject({modelId:'one',status:'success',result:{models:[{modelId:'one',imageInput:'supported'}]}});
    });
    expect(probe).toHaveBeenCalledTimes(2);
    expect(probe.mock.calls.every(([options])=>options.model==='one')).toBe(true);
    expect(readFileSync(configPath,'utf8')).toBe(raw);
  });

  it.each(['unrelated edit', 'credential edit'])('runs a detached task against the latest config after %s', async (change) => {
    let finish;
    const waiting = new Promise(resolve => { finish = resolve; });
    const probe = vi.fn().mockImplementationOnce(() => waiting).mockResolvedValue({ ok: true });
    const provider = { protocol: 'openai', url: 'https://custom.example/v1', apiKey: 'original-key', models: { 'model-a': {} } };
    const initial = { schemaVersion: 1, agent: { model: 'HXAPI/model-a' }, model: { providers: { HXAPI: provider } } };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial), { probe });
    const started = await request('/api/config/connection-test-tasks', { method: 'POST', body: JSON.stringify({ providerId: 'HXAPI' }) });
    expect(started.status).toBe(202);
    expect(started.body.task.status).toBe('testing');
    expect(JSON.stringify(started.body)).not.toContain('original-key');
    // The start HTTP response has closed, but a separate read still sees the task.
    const pending = await request('/api/config/connection-test-tasks');
    expect(pending.body.tasks[0].status).toBe('testing');
    const duplicate = await request('/api/config/connection-test-tasks', { method: 'POST', body: JSON.stringify({ providerId: 'HXAPI' }) });
    expect(duplicate.status).toBe(409);
    expect(probe).toHaveBeenCalledTimes(1);
    const next = structuredClone(initial);
    next.memory = { enabled: false };
    if (change === 'credential edit') next.model.providers.HXAPI.apiKey = 'new-key';
    const edit = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(next) }) });
    expect(edit.status).toBe(200);
    finish({ ok: true });
    await vi.waitFor(async () => {
      const state = await request('/api/config/connection-test-tasks');
      expect(state.body.tasks[0].status).toBe(change === 'credential edit' ? 'saveError' : 'success');
    });
    const disk = parseYaml(readFileSync(configPath, 'utf8'));
    expect(disk.memory.enabled).toBe(false);
    if (change === 'credential edit') {
      expect(disk.model.providers.HXAPI.apiKey).toBe('new-key');
      expect(disk.model.providers.HXAPI.models['model-a'].connectionTest).toBeUndefined();
    } else {
      expect(disk.model.providers.HXAPI.apiKey).toBe('original-key');
      expect(disk.model.providers.HXAPI.models['model-a'].connectionTest.status).toBe('passed');
    }
  });

  it('keeps hand-written provider formatting when a detached connection test saves', async () => {
    const raw = [
      '# model config maintained outside the UI',
      'schemaVersion: 1',
      'agent:',
      '    model: HXAPI/model-a',
      'model:',
      '    providers:',
      '        HXAPI:',
      '            protocol: openai',
      '            url: https://custom.example/v1',
      '            apiKey: private-test-key',
      '            models:',
      '                model-a: {}',
      '',
    ].join('\n');
    const { request, configPath } = await createDiskConfigApp(raw, {
      probe: vi.fn().mockResolvedValue({ ok: true }),
    });

    const started = await request('/api/config/connection-test-tasks', {
      method: 'POST',
      body: JSON.stringify({ providerId: 'HXAPI' }),
    });
    expect(started.status).toBe(202);
    await vi.waitFor(async () => {
      const state = await request('/api/config/connection-test-tasks');
      expect(state.body.tasks[0].status).toBe('success');
    });

    const saved = readFileSync(configPath, 'utf8');
    expect(saved).toContain('# model config maintained outside the UI');
    expect(saved).toContain('            apiKey: private-test-key');
    expect(() => parseYaml(saved)).not.toThrow();
  });

  it.each(['HXAPI', 'Gemini', 'OpenAI'])('preserves %s through masked-key testing, real disk save and reload', async (id) => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const lower = id.toLowerCase();
    const initial = {
      schemaVersion: 1, agent: { model: `${id}/model-a` },
      model: { providers: {
        [id]: { protocol: 'openai', url: 'https://custom.example/v1', apiKey: 'private-test-key', models: { 'model-a': {} } },
        [lower]: { protocol: 'openai', url: 'https://other.example/v1', apiKey: 'other-key', models: { 'model-a': {} } },
      } },
    };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial), { probe });
    const tested = await request('/api/config/test-connections', { method: 'POST', body: JSON.stringify({
      providerId: id, protocol: 'openai', endpoint: 'https://custom.example/v1', apiKey: '********', models: ['model-a'], retryPolicy: {},
    }) });
    expect(tested.status).toBe(200);
    expect(tested.body.status).toBe('passed');
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ protocol: 'openai', apiKey: 'private-test-key' }));
    const loaded = await request('/api/config');
    const saved = await request('/api/config', { method: 'PUT', body: JSON.stringify({
      raw: loaded.body.raw, baseRevision: loaded.body.revision, modelTestBindings: [{ testId: tested.body.testId }],
    }) });
    expect(saved.status).toBe(200);
    const disk = parseYaml(readFileSync(configPath, 'utf8'));
    expect(disk.model.providers[id].models['model-a'].connectionTest.status).toBe('passed');
    expect(disk.model.providers[id].apiKey).toBe('private-test-key');
    expect(disk.model.providers[lower]).toEqual(initial.model.providers[lower]);
    expect(disk.agent.model).toBe(`${id}/model-a`);
    const reloaded = await request('/api/config');
    expect(reloaded.body.config.model.providers[id].models['model-a'].connectionTest.status).toBe('passed');
  });

  it('uses a custom endpoint for catalog providers', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const { requestStatus } = await createConfigApp({ probe });
    const response = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      body: JSON.stringify({
        providerId: 'openai',
        endpoint: 'https://proxy.example/v1///',
        apiKey: 'key',
        models: ['model-a'],
        retryPolicy: retryPolicy(),
      }),
    });
    expect(response.status).toBe(200);
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ baseUrl: 'https://proxy.example/v1' }));
  });

  it('reuses the text probe endpoint for the image probe', async () => {
    const probe = vi.fn()
      .mockResolvedValueOnce({ ok: true, endpointUrl: 'https://fallback.example/chat/completions' })
      .mockResolvedValueOnce({ ok: true });
    const { requestStatus } = await createConfigApp({ probe });
    const response = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      body: JSON.stringify({ providerId: 'openai', apiKey: 'key', models: ['model-a'], retryPolicy: retryPolicy() }),
    });
    expect(response.status).toBe(200);
    expect(probe).toHaveBeenNthCalledWith(2, expect.objectContaining({
      endpointUrl: 'https://fallback.example/chat/completions',
    }));
  });

  it('matches a connection test against a catalog default endpoint when provider url is empty', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: '', apiKey: 'key', models: {} } } },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial, probe });
    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      body: JSON.stringify({ providerId: 'openai', apiKey: 'key', models: ['model-a'], retryPolicy: retryPolicy() }),
    });
    expect(tested.status).toBe(200);
    const next = {
      ...initial,
      model: { providers: { openai: { ...initial.model.providers.openai, models: { 'model-a': {} } } } },
    };
    const saved = await requestStatus('/api/config', {
      method: 'PUT',
      headers: { 'x-user': 'one' },
      body: JSON.stringify({ config: next, modelTestBindings: [{ testId: tested.body.testId }] }),
    });
    expect(saved.status).toBe(200);
    expect(writePilotDeckConfig).toHaveBeenCalled();
  });

  it('matches the UI catalog endpoint for MiniMax when provider url is empty', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const initial = {
      agent: { model: 'minimax/model-a' },
      model: { providers: { minimax: { protocol: 'openai', url: '', apiKey: 'key', models: {} } } },
    };
    const { requestStatus } = await createConfigApp({ config: initial, probe });
    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      body: JSON.stringify({ providerId: 'minimax', apiKey: 'key', models: ['model-a'], retryPolicy: retryPolicy() }),
    });
    expect(tested.status).toBe(200);
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ baseUrl: 'https://api.minimax.io/v1' }));
  });

  it('runs batch text/image probes and accepts manual image capabilities', async () => {
    const probe = vi.fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, imageUnsupported: false, error: 'unknown' })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true });
    const { requestStatus } = await createConfigApp({ probe });
    const body = {
      providerId: 'openai',
      apiKey: 'key',
      models: ['model-a', 'model-b'],
      retryPolicy: retryPolicy(),
    };

    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify(body),
    });
    expect(tested.status).toBe(200);
    expect(tested.body.status).toBe('manual_input_required');
    expect(tested.body.models).toEqual([
      expect.objectContaining({ modelId: 'model-a', textInput: 'supported', imageInput: 'unknown' }),
      expect.objectContaining({ modelId: 'model-b', textInput: 'supported', imageInput: 'supported' }),
    ]);

    const completed = await requestStatus(`/api/config/test-connections/${tested.body.testId}/image-capabilities`, {
      method: 'PUT',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ models: [{ modelId: 'model-a', imageInput: 'unsupported' }] }),
    });
    expect(completed.status).toBe(200);
    expect(completed.body.status).toBe('passed');

    const replayed = await requestStatus(`/api/config/test-connections/${tested.body.testId}/image-capabilities`, {
      method: 'PUT',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ models: [{ modelId: 'model-a', imageInput: 'unsupported' }] }),
    });
    expect(replayed.status).toBe(200);
    expect(replayed.body).toEqual(completed.body);

    expect(probe).toHaveBeenCalledTimes(4);
    expect(probe).toHaveBeenNthCalledWith(1, expect.objectContaining({ retryPolicy: body.retryPolicy }));
  });

  it('reuses a saved provider key when the settings UI submits a masked key', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const { requestStatus } = await createConfigApp({
      config: {
        model: {
          providers: {
            openai: {
              protocol: 'openai',
              url: 'https://api.openai.com/v1',
              apiKey: 'saved-secret',
              models: {},
            },
          },
        },
      },
      probe,
    });
    const response = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({
        providerId: 'openai',
        apiKey: '********',
        models: ['model-a'],
        retryPolicy: retryPolicy(),
      }),
    });
    expect(response.status).toBe(200);
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'saved-secret' }));
  });

  it('does not reuse a masked saved key after the provider endpoint changes', async () => {
    const probe = vi.fn();
    const { requestStatus } = await createConfigApp({
      config: {
        model: {
          providers: {
            openai: {
              protocol: 'openai',
              url: 'https://api.openai.com/v1',
              apiKey: 'saved-secret',
              models: {},
            },
          },
        },
      },
      probe,
    });

    const response = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({
        providerId: 'openai',
        protocol: 'openai',
        endpoint: 'https://proxy.example/v1',
        apiKey: '********',
        models: ['model-a'],
        retryPolicy: retryPolicy(),
      }),
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('CREDENTIAL_SCOPE_MISMATCH');
    expect(probe).not.toHaveBeenCalled();
  });

  it('uses the environment key instead of a saved literal when the submitted key is blank', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-from-env');
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const { requestStatus } = await createConfigApp({
      config: {
        model: {
          providers: {
            openai: {
              protocol: 'openai',
              url: 'https://api.openai.com/v1',
              apiKey: 'saved-secret',
              models: {},
            },
          },
        },
      },
      probe,
    });

    const response = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({
        providerId: 'openai',
        protocol: 'openai',
        endpoint: 'https://api.openai.com/v1',
        apiKey: '',
        models: ['model-a'],
        retryPolicy: retryPolicy(),
      }),
    });

    expect(response.status).toBe(200);
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'sk-from-env' }));
    expect(probe).not.toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'saved-secret' }));
  });

  it('does not send a catalog environment key to a saved custom endpoint', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-from-env');
    const probe = vi.fn();
    const { requestStatus } = await createConfigApp({
      config: {
        model: {
          providers: {
            openai: {
              protocol: 'openai',
              url: 'https://proxy.example/v1',
              models: {},
            },
          },
        },
      },
      probe,
    });

    const response = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({
        providerId: 'openai',
        protocol: 'openai',
        endpoint: 'https://proxy.example/v1',
        apiKey: '',
        models: ['model-a'],
        retryPolicy: retryPolicy(),
      }),
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('CREDENTIAL_SCOPE_MISMATCH');
    expect(probe).not.toHaveBeenCalled();
  });

  it('tests and binds a provider that uses its catalog environment API key', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-from-env');
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const initial = {
      agent: { model: 'openai/model-a' },
      model: {
        providers: {
          openai: {
            protocol: 'openai',
            url: 'https://api.openai.com/v1',
            models: { 'model-a': {} },
          },
        },
      },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({
      config: initial,
      probe,
    });
    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({
        providerId: 'openai',
        apiKey: '',
        models: ['model-a'],
        retryPolicy: retryPolicy(),
      }),
    });

    expect(tested.status).toBe(200);
    expect(probe).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'sk-from-env' }));

    const saved = await requestStatus('/api/config', {
      method: 'PUT',
      headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({
        config: initial,
        modelTestBindings: [{ testId: tested.body.testId }],
      }),
    });

    expect(saved.status).toBe(200);
    expect(writePilotDeckConfig.mock.calls[0][0].model.providers.openai.models['model-a'].connectionTest)
      .toMatchObject({ status: 'passed' });
  });

  it('isolates config test IDs by user', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: false, code: 'MODEL_NOT_FOUND', error: 'missing' });
    const { requestStatus } = await createConfigApp({ probe });
    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST',
      headers: { 'x-user': 'owner' },
      body: JSON.stringify({ providerId: 'openai', apiKey: 'key', models: ['model-a'], retryPolicy: retryPolicy() }),
    });
    const otherUser = await requestStatus(`/api/config/test-connections/${tested.body.testId}/image-capabilities`, {
      method: 'PUT',
      headers: { 'x-user': 'other' },
      body: JSON.stringify({ models: [{ modelId: 'model-a', imageInput: 'supported' }] }),
    });
    expect(otherUser.status).toBe(404);
  });

  it('binds a passing test to model configuration during save', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial, probe });
    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST', headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ providerId: 'openai', apiKey: 'key', models: ['model-a'], retryPolicy: { maxRetries: 1, maxStreamRetries: 1, streamIdleTimeoutMs: 1000 } }),
    });
    expect(tested.status).toBe(200);
    expect(tested.body.status).toBe('passed');

    const saved = await requestStatus('/api/config', {
      method: 'PUT', headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ config: initial, modelTestBindings: [{ testId: tested.body.testId }] }),
    });
    expect(saved.status).toBe(200);
    expect(writePilotDeckConfig.mock.calls[0][0].model.providers.openai.models['model-a'].connectionTest).toMatchObject({ status: 'passed', textInput: 'supported', imageInput: 'supported' });
    expect(writePilotDeckConfig.mock.calls[0][0].model.providers.openai.models['model-a'].multimodal).toMatchObject({ input: ['text', 'image'] });
  });

  it('writes a passing binding for a newly referenced model', async () => {
    const probe = vi.fn().mockResolvedValue({ ok: true });
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial, probe });
    const tested = await requestStatus('/api/config/test-connections', {
      method: 'POST', headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ providerId: 'openai', apiKey: 'key', models: ['model-b'], retryPolicy: { maxRetries: 1, maxStreamRetries: 1, streamIdleTimeoutMs: 1000 } }),
    });
    const next = {
      ...initial,
      agent: { model: 'openai/model-b' },
      model: { providers: { openai: { ...initial.model.providers.openai, models: { 'model-a': {}, 'model-b': {} } } } },
    };
    const saved = await requestStatus('/api/config', {
      method: 'PUT', headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ config: next, modelTestBindings: [{ testId: tested.body.testId }] }),
    });
    expect(saved.status).toBe(200);
    expect(writePilotDeckConfig.mock.calls[0][0].model.providers.openai.models['model-b'].connectionTest).toMatchObject({ status: 'passed' });
  });

  it('accepts a newly referenced model without a connection test', async () => {
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus } = await createConfigApp({ config: initial });
    const next = {
      ...initial,
      agent: { model: 'openai/model-b' },
      model: { providers: { openai: { ...initial.model.providers.openai, models: { 'model-a': {}, 'model-b': {} } } } },
    };
    const response = await requestStatus('/api/config', {
      method: 'PUT', headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ config: next }),
    });
    expect(response.status).toBe(200);
  });

  it('allows an existing untested model to become the agent model', async () => {
    const initial = stringifyYaml({
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    });
    const { request } = await createDiskConfigApp(initial);
    const added = stringifyYaml({
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {}, 'model-b': {} } } } },
    });
    const first = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: added }) });
    expect(first.status).toBe(200);

    const referenced = stringifyYaml({
      agent: { model: 'openai/model-b' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {}, 'model-b': {} } } } },
    });
    const second = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: referenced }) });
    expect(second.status).toBe(200);
  });

  it('returns a user-facing error string for invalid test bindings', async () => {
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus } = await createConfigApp({ config: initial });
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: initial, modelTestBindings: [{ testId: 'missing-test' }] }),
    });
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'TEST_NOT_FOUND', error: 'Connection test was not found.', testId: 'missing-test' });
  });

  it('allows new subagent and memory references without separate test bindings', async () => {
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial });
    const next = {
      ...initial,
      agent: { model: 'openai/model-a', subagents: { default: 'openai/model-b' } },
      memory: { enabled: true, model: 'openai/model-b' },
      model: { providers: { openai: { ...initial.model.providers.openai, models: { 'model-a': {}, 'model-b': {} } } } },
    };
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: next }),
    });
    expect(response.status).toBe(200);
    expect(writePilotDeckConfig).toHaveBeenCalled();
  });

  it('allows router and pricing references without separate model test bindings', async () => {
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus } = await createConfigApp({ config: initial });
    const next = {
      ...initial,
      memory: { model: 'openai/model-b' },
      router: {
        scenarios: { default: 'openai/model-b' },
        stats: { modelPricing: { 'openai/model-b': { input: 1, output: 1 } }, baselineModel: { provider: 'openai', model: 'model-b' } },
      },
      model: { providers: { openai: { ...initial.model.providers.openai, models: { 'model-a': {}, 'model-b': {} } } } },
    };
    const response = await requestStatus('/api/config', {
      method: 'PUT', headers: { 'x-user': 'settings-user' },
      body: JSON.stringify({ config: next }),
    });
    expect(response.status).toBe(200);
  });

  it('allows an unreferenced new model without a binding', async () => {
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial });
    const next = {
      ...initial,
      model: { providers: { openai: { ...initial.model.providers.openai, models: { 'model-a': {}, 'model-b': {} } } } },
    };
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: next }),
    });
    expect(response.status).toBe(200);
    expect(writePilotDeckConfig).toHaveBeenCalled();
  });

  it('allows an existing model connection change without a binding', async () => {
    const initial = {
      agent: { model: 'openai/model-a' },
      model: { providers: { openai: { protocol: 'openai', url: 'https://api.openai.com/v1', apiKey: 'key', models: { 'model-a': {} } } } },
    };
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial });
    const next = {
      ...initial,
      model: { providers: { openai: { ...initial.model.providers.openai, url: 'https://api.example.test/v1', models: { 'model-a': {} } } } },
    };
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: next }),
    });
    expect(response.status).toBe(200);
    expect(writePilotDeckConfig).toHaveBeenCalled();
  });

});

describe('config model reference and rename routes', () => {
  const baseConfig = {
    agent: { model: 'old-provider/old-model', subagents: { default: 'old-provider/old-model' } },
    memory: { model: 'old-provider/old-model' },
    model: { providers: { 'old-provider': { protocol: 'openai', url: 'https://example.test/v1', apiKey: 'key', models: { 'old-model': {} } } } },
    router: {
      scenarios: { default: 'old-provider/old-model' },
      fallback: { default: ['old-provider/old-model'] },
      tokenSaver: { judge: 'old-provider/old-model', tiers: { fast: { model: 'old-provider/old-model' } } },
      stats: {
        modelPricing: { 'old-provider/old-model': { input: 1, output: 2 } },
        baselineModel: { provider: 'old-provider', model: 'old-model' },
      },
    },
  };

  it('returns references without exposing credentials', async () => {
    const { requestStatus } = await createConfigApp({ config: baseConfig });
    const response = await requestStatus('/api/config/model-references?providerId=old-provider&modelId=old-model');
    expect(response.status).toBe(200);
    expect(response.body.references).toHaveLength(8);
    expect(JSON.stringify(response.body)).not.toContain('key');
  });

  it('supports provider-level reference lookup', async () => {
    const { requestStatus } = await createConfigApp({ config: baseConfig });
    const response = await requestStatus('/api/config/model-references?providerId=old-provider');
    expect(response.status).toBe(200);
    expect(response.body.modelId).toBeUndefined();
    expect(response.body.references).toHaveLength(8);
  });

  it.each(['HX API', 'my.provider', '自定义模型', `provider-${'a'.repeat(64)}`])('looks up references for legacy provider ID %s', async (providerId) => {
    const config = structuredClone(baseConfig);
    rewriteModelReferences(config, { providerRenames: new Map([['old-provider', providerId]]) });
    config.model.providers = { [providerId]: config.model.providers['old-provider'] };
    const { requestStatus } = await createConfigApp({ config });
    for (const modelId of [undefined, 'old-model']) {
      const params = new URLSearchParams({ providerId });
      if (modelId) params.set('modelId', modelId);
      const response = await requestStatus(`/api/config/model-references?${params}`);
      expect(response.status).toBe(200);
      expect(response.body.references).toHaveLength(8);
      expect(response.body.references.every(ref => ref.value === `${providerId}/old-model`)).toBe(true);
      expect(JSON.stringify(response.body)).not.toContain('apiKey');
    }
  });

  it('looks up legacy model IDs containing spaces', async () => {
    const config = {
      agent: { model: 'HX API/legacy model' },
      model: { providers: { 'HX API': { ...baseConfig.model.providers['old-provider'], models: { 'legacy model': {} } } } },
    };
    const { requestStatus } = await createConfigApp({ config });
    const params = new URLSearchParams({ providerId: 'HX API', modelId: 'legacy model' });
    const response = await requestStatus(`/api/config/model-references?${params}`);
    expect(response.status).toBe(200);
    expect(response.body.references).toEqual([{ path: 'agent.model', value: 'HX API/legacy model', kind: 'agent' }]);
  });

  it.each([
    '', '?providerId=', '?providerId=%20', '?providerId[]=HXAPI', '?providerId=HXAPI&providerId=other',
    '?providerId=HXAPI&modelId[]=model', '?providerId=HXAPI&modelId=model&modelId=other',
  ])('rejects malformed reference lookup parameters %s', async (query) => {
    const { requestStatus } = await createConfigApp({ config: baseConfig });
    const response = await requestStatus(`/api/config/model-references${query}`);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it('persists edits, renames and deletions of legacy providers while preserving credentials and references', async () => {
    const provider = { ...baseConfig.model.providers['old-provider'], models: { used: {}, unused: {} } };
    const initial = {
      agent: { model: 'HX API/used' },
      model: { providers: { 'HX API': provider, 'unused API': provider } },
    };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
    const lookup = await request('/api/config/model-references?providerId=HX%20API&modelId=unused');
    expect(lookup.status).toBe(200);
    expect(lookup.body.references).toEqual([]);

    const next = (await request('/api/config')).body.config;
    next.model.providers['HX API'].timeoutMs = 45000;
    delete next.model.providers['HX API'].models.unused;
    expect((await request('/api/config', { method: 'PUT', body: JSON.stringify({ config: next }) })).status).toBe(200);
    let saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(saved.model.providers['HX API']).toMatchObject({ apiKey: 'key', timeoutMs: 45000, models: { used: {} } });
    expect(saved.model.providers['HX API'].models.unused).toBeUndefined();

    const blocked = structuredClone(saved);
    delete blocked.model.providers['HX API'];
    expect((await request('/api/config', { method: 'PUT', body: JSON.stringify({ config: blocked }) })).body.code).toBe('MODEL_IN_USE');

    saved.model.providers.HXAPI = saved.model.providers['HX API'];
    saved.model.providers.HXAPI.apiKey = '********';
    delete saved.model.providers['HX API'];
    expect((await request('/api/config/model-references?providerId=unused%20API')).body.references).toEqual([]);
    delete saved.model.providers['unused API'];
    expect((await request('/api/config', {
      method: 'PUT', body: JSON.stringify({ config: saved, providerRenames: [{ from: 'HX API', to: 'HXAPI' }] }),
    })).status).toBe(200);
    saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(saved.agent.model).toBe('HXAPI/used');
    expect(saved.model.providers.HXAPI.apiKey).toBe('key');
    expect(Object.keys(saved.model.providers)).toEqual(['HXAPI']);
  });

  it('supports model IDs containing slashes', async () => {
    const config = {
      agent: { model: 'custom/anthropic/claude-sonnet-4-6' },
      model: {
        providers: {
          custom: {
            protocol: 'openai',
            url: 'https://example.test/v1',
            apiKey: 'key',
            models: { 'anthropic/claude-sonnet-4-6': {} },
          },
        },
      },
    };
    const { requestStatus } = await createConfigApp({ config });
    const response = await requestStatus(
      '/api/config/model-references?providerId=custom&modelId=anthropic%2Fclaude-sonnet-4-6',
    );
    expect(response.status).toBe(200);
    expect(response.body.references).toEqual([
      {
        path: 'agent.model',
        value: 'custom/anthropic/claude-sonnet-4-6',
        kind: 'agent',
      },
    ]);
  });

  it('atomically rewrites provider/model references and pricing keys', async () => {
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: baseConfig });
    const nextConfig = structuredClone(baseConfig);
    nextConfig.model.providers = {
      'new-provider': { ...nextConfig.model.providers['old-provider'], models: { 'new-model': {} } },
    };
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        config: nextConfig,
        providerRenames: [{ from: 'old-provider', to: 'new-provider' }],
        modelRenames: [{ providerId: 'new-provider', from: 'old-model', to: 'new-model' }],
      }),
    });
    expect(response.status).toBe(200);
    const saved = writePilotDeckConfig.mock.calls[0][0];
    expect(saved.agent.model).toBe('new-provider/new-model');
    expect(saved.router.tokenSaver.tiers.fast.model).toBe('new-provider/new-model');
    expect(saved.router.stats.modelPricing).toEqual({ 'new-provider/new-model': { input: 1, output: 2 } });
    expect(saved.router.stats.baselineModel).toEqual({ provider: 'new-provider', model: 'new-model' });
  });

  it('rewrites legacy string baseline references', () => {
    const config = structuredClone(baseConfig);
    config.router.stats.baselineModel = 'old-provider/old-model';
    rewriteModelReferences(config, {
      providerRenames: new Map([['old-provider', 'new-provider']]),
      modelRenames: new Map([['old-provider/old-model', { providerId: 'new-provider', modelId: 'new-model' }]]),
    });
    expect(config.router.stats.baselineModel).toBe('new-provider/new-model');
  });

  it('rejects deletion while a model remains referenced', async () => {
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: baseConfig });
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: { ...baseConfig, model: { providers: {} } } }),
    });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('MODEL_IN_USE');
    expect(writePilotDeckConfig).not.toHaveBeenCalled();
  });

  it('allows deletion of an unreferenced model', async () => {
    const initial = structuredClone(baseConfig);
    initial.model.providers['old-provider'].models.unused = {};
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: initial });
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: baseConfig }),
    });
    expect(response.status).toBe(200);
    expect(writePilotDeckConfig).toHaveBeenCalled();
  });

  it('rejects rename metadata that does not match the provider map', async () => {
    const { requestStatus, writePilotDeckConfig } = await createConfigApp({ config: baseConfig });
    const response = await requestStatus('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        config: baseConfig,
        providerRenames: [{ from: 'missing', to: 'new-provider' }],
      }),
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('RENAME_INVALID');
    expect(writePilotDeckConfig).not.toHaveBeenCalled();
  });
});

describe('config model removal route', () => {
  const provider = (models) => ({
    protocol: 'openai',
    url: 'https://example.test/v1',
    apiKey: 'secret-key',
    models: Object.fromEntries(models.map(id => [id, {}])),
  });
  const initial = {
    agent: { model: 'HX API/qwen3.6-27b' },
    model: { providers: { 'HX API': provider(['qwen3.6-27b']), deepseek: provider(['deepseek-chat', 'deepseek-reasoner']) } },
    router: {
      enabled: true,
      scenarios: { default: 'HX API/qwen3.6-27b' },
      fallback: { default: ['HX API/qwen3.6-27b', 'deepseek/deepseek-reasoner'] },
      stats: { modelPricing: { 'HX API/qwen3.6-27b': { input: 1, output: 2 } } },
    },
  };
  const post = (request, body) => request('/api/config/model-removal', { method: 'POST', body: JSON.stringify(body) });

  it('previews the repair without writing', async () => {
    const raw = stringifyYaml(initial);
    const { request, configPath } = await createDiskConfigApp(raw);
    const preview = await post(request, { providerId: 'HX API', dryRun: true });
    expect(preview.status).toBe(200);
    expect(preview.body.blocked.code).toBe('REPLACEMENT_REQUIRED');
    expect(preview.body.replacementOptions).toEqual(['deepseek/deepseek-chat', 'deepseek/deepseek-reasoner']);
    expect(preview.body.revision).toMatch(/^[0-9a-f]{64}$/);
    expect(preview.body.config).toBeUndefined();
    expect(JSON.stringify(preview.body)).not.toContain('secret-key');
    expect(readFileSync(configPath, 'utf8')).toBe(raw);
  });

  it('removes a referenced provider and repairs references in one write', async () => {
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
    const preview = await post(request, { providerId: 'HX API', replacement: 'deepseek/deepseek-chat', dryRun: true });
    expect(preview.body.blocked).toBeNull();
    const response = await post(request, { providerId: 'HX API', replacement: 'deepseek/deepseek-chat', baseRevision: preview.body.revision });
    expect(response.status).toBe(200);
    expect(response.body.removal.changes.length).toBeGreaterThan(0);
    expect(JSON.stringify(response.body)).not.toContain('secret-key');
    const saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(Object.keys(saved.model.providers)).toEqual(['deepseek']);
    expect(saved.model.providers.deepseek.apiKey).toBe('secret-key');
    expect(saved.agent.model).toBe('deepseek/deepseek-chat');
    expect(saved.router.scenarios.default).toBe('deepseek/deepseek-chat');
    expect(saved.router.fallback).toEqual(initial.router.fallback);
    expect(saved.router.stats.modelPricing).toEqual({});
  });

  it('removes a single model the same way', async () => {
    const config = structuredClone(initial);
    config.model.providers['HX API'] = provider(['qwen3.6-27b', 'qwen-max']);
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(config));
    const preview = await post(request, { providerId: 'HX API', modelId: 'qwen3.6-27b', dryRun: true });
    expect(preview.body.replacementOptions).toContain('HX API/qwen-max');
    const response = await post(request, { providerId: 'HX API', modelId: 'qwen3.6-27b', replacement: 'HX API/qwen-max', baseRevision: preview.body.revision });
    expect(response.status).toBe(200);
    const saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(Object.keys(saved.model.providers['HX API'].models)).toEqual(['qwen-max']);
    expect(saved.agent.model).toBe('HX API/qwen-max');
  });

  it.each([false, true])('ignores legacy fallback references in preview and retains the YAML (whole provider: %s)', async (wholeProvider) => {
    const config = structuredClone(initial);
    config.model.providers.retired = provider(['old', 'spare']);
    config.router.fallback.default = ['retired/old', 'HX API/qwen3.6-27b'];
    config.router.tokenSaver = {
      enabled: true, judge: 'HX API/qwen3.6-27b', defaultTier: 'medium',
      tiers: { medium: { model: 'deepseek/deepseek-reasoner' } },
    };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(config));
    const target = { providerId: 'retired', ...(wholeProvider ? {} : { modelId: 'old' }) };
    const preview = await post(request, { ...target, dryRun: true });
    expect(preview.status).toBe(200);
    expect(preview.body.blocked).toBeNull();
    expect(preview.body.changes).toEqual([]);
    const response = await post(request, { ...target, baseRevision: preview.body.revision });
    expect(response.status).toBe(200);
    const saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(saved.router.fallback).toEqual(config.router.fallback);
    expect(saved.router.tokenSaver).toEqual(config.router.tokenSaver);
    expect(saved.agent.model).toBe(config.agent.model);
    if (wholeProvider) expect(saved.model.providers.retired).toBeUndefined();
    else expect(saved.model.providers.retired.models).toEqual({ spare: {} });
  });

  it.each([true, false])('can reload memory inheritance after removal (memory enabled=%s)', async (enabled) => {
    const config = structuredClone(initial);
    config.memory = { enabled, model: 'HX API/qwen3.6-27b' };
    config.agent.subagents = { default: 'HX API/qwen3.6-27b' };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(config));
    const preview = await post(request, { providerId: 'HX API', replacement: 'deepseek/deepseek-chat', dryRun: true });
    const response = await post(request, { providerId: 'HX API', replacement: 'deepseek/deepseek-chat', baseRevision: preview.body.revision });
    expect(response.status).toBe(200);
    const saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(saved.memory).not.toHaveProperty('model');
    expect(saved.agent.subagents.default).toBe('inherit');

    // Use the Gateway's real loader, not the UI validator or mocked reloader:
    // a successful API write must also survive restarting the application.
    const { loadPilotConfig } = await import('../../../src/pilot/config/loadPilotConfig.ts');
    const snapshot = loadPilotConfig({ configPath, env: { PILOT_HOME: dirname(configPath) } });
    expect(snapshot.config.agent.model.id).toBe('deepseek/deepseek-chat');
    expect(snapshot.config.memory.model).toBeUndefined();
    expect(snapshot.config.memory.enabled).toBe(enabled);
    expect(snapshot.diagnostics.some(diagnostic => diagnostic.severity === 'fatal')).toBe(false);
  });

  it('requires a fresh preview revision', async () => {
    const { request } = await createDiskConfigApp(stringifyYaml(initial));
    const missing = await post(request, { providerId: 'HX API', replacement: 'deepseek/deepseek-chat' });
    expect(missing.status).toBe(400);
    const stale = await post(request, { providerId: 'HX API', replacement: 'deepseek/deepseek-chat', baseRevision: 'stale' });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('CONFIG_CONFLICT');
  });

  it('refuses to apply a plan that still needs a replacement', async () => {
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
    const preview = await post(request, { providerId: 'HX API', dryRun: true });
    const before = readFileSync(configPath, 'utf8');
    const response = await post(request, { providerId: 'HX API', baseRevision: preview.body.revision });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('REPLACEMENT_REQUIRED');
    expect(readFileSync(configPath, 'utf8')).toBe(before);
    const invalid = await post(request, { providerId: 'HX API', replacement: 'HX API/qwen3.6-27b', baseRevision: preview.body.revision });
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('REPLACEMENT_INVALID');
  });

  it.each([
    {}, { providerId: '' }, { providerId: 'HX API', modelId: 1 }, { providerId: 'HX API', dryRun: 'yes' },
  ])('rejects malformed removal requests %#', async (body) => {
    const { request } = await createDiskConfigApp(stringifyYaml(initial));
    const response = await post(request, body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });
});

describe('config test-web-search route', () => {
  it.each([
    ['glm', 401, { error: { code: '401', message: 'token expired or incorrect' } }, 'HTTP 401: token expired or incorrect'],
    ['tavily', 403, { error: 'Invalid API key' }, 'HTTP 403: Invalid API key'],
    ['brave', 400, { error: { code: 'VALIDATION', msg: 'Invalid request' } }, 'HTTP 400, code=VALIDATION: Invalid request'],
    ['serper', 403, { message: 'Forbidden' }, 'HTTP 403: Forbidden'],
    ['exa', 401, { error: { message: 'Invalid credential' } }, 'HTTP 401: Invalid credential'],
    ['glm', 200, { error: { code: '1000', message: 'Authentication failed' } }, 'code=1000: Authentication failed'],
  ])('shows readable %s API errors for HTTP %s', async (provider, status, payload, expected) => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(payload, { ok: status < 400, status })));
    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/test-web-search', {
      method: 'POST', body: JSON.stringify({ provider, apiKey: 'synthetic-key' }),
    });
    expect(response.body).toMatchObject({ ok: false, error: expected });
    expect(response.body.error).not.toContain('[object Object]');
  });

  it('falls back to the HTTP status when an error response is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(null, {
      ok: false, status: 403, statusText: 'Forbidden',
      json: async () => { throw new SyntaxError('Invalid JSON'); },
    })));
    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/test-web-search', {
      method: 'POST', body: JSON.stringify({ provider: 'glm', apiKey: 'synthetic-key' }),
    });
    expect(response.body).toMatchObject({ ok: false, error: 'HTTP 403: Forbidden' });
  });

  it('redacts keys echoed in structured provider errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      error: { code: '401', message: 'Invalid secret+/ or secret%2B%2F' },
    }, { ok: false, status: 401 })));
    const { requestStatus } = await createConfigApp();
    const response = await requestStatus('/api/config/test-web-search', {
      method: 'POST', body: JSON.stringify({ provider: 'glm', apiKey: 'secret+/' }),
    });
    expect(response.body.error).toBe('HTTP 401: Invalid [redacted] or [redacted]');
  });

  it.each([
    ['baidu', { references: [{ type: 'web', title: '百度', url: 'https://example.test' }] }],
    ['bocha', { code: 200, data: { webPages: { value: [{ name: '博查', url: 'https://example.test' }] } } }],
    ['exa', { results: [{ title: 'Exa', url: 'https://example.test' }] }],
    ['serpapi', { organic_results: [{ title: 'Bing', link: 'https://example.test' }] }],
  ])('probes %s using the same adapter as runtime searches', async (provider, payload) => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => { captured = { url: String(url), init }; return jsonResponse(payload); }));
    const { requestStatus } = await createConfigApp();
    const result = await requestStatus('/api/config/test-web-search', { method: 'POST', body: JSON.stringify({ provider, apiKey: 'test-key', ...(provider === 'serpapi' ? { searchEngine: 'bing' } : {}) }) });
    expect(result.body).toMatchObject({ ok: true, organicCount: 1 });
    if (provider === 'serpapi') {
      const url = new URL(captured.url);
      expect(url.searchParams.get('engine')).toBe('bing'); expect(url.searchParams.get('q')).toBe('hello');
    } else {
      const body = JSON.parse(captured.init.body);
      expect(provider === 'baidu' ? body.resource_type_filter[0].top_k : provider === 'bocha' ? body.count : body.numResults).toBe(3);
    }
  });
  it('rejects unsupported engines before requesting and redacts SerpAPI errors', async () => {
    const fetch = vi.fn(async () => jsonResponse({ error: 'invalid secret+/ key' })); vi.stubGlobal('fetch', fetch);
    const { requestStatus } = await createConfigApp();
    const invalid = await requestStatus('/api/config/test-web-search', { method: 'POST', body: JSON.stringify({ provider: 'serpapi', apiKey: 'secret+/', searchEngine: 'unsupported' }) });
    expect(invalid.status).toBe(400); expect(fetch).not.toHaveBeenCalled();
    const failed = await requestStatus('/api/config/test-web-search', { method: 'POST', body: JSON.stringify({ provider: 'serpapi', apiKey: 'secret+/' }) });
    expect(failed.body.ok).toBe(false); expect(failed.body.error).not.toContain('secret+/');
  });
  it('probes GLM with its bearer header and request body', async () => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ search_result: [{ title: 'result' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({ provider: 'glm', apiKey: 'glm-key' }),
    });

    expect(data.status).toBe(200);
    expect(data.body).toMatchObject({ ok: true, organicCount: 1 });
    expect(captured.url).toBe('https://api.z.ai/api/paas/v4/web_search');
    expect(captured.init.headers.Authorization).toBe('Bearer glm-key');
    expect(JSON.parse(captured.init.body)).toEqual({
      search_engine: 'search-prime',
      search_query: 'hello',
      count: 3,
      search_recency_filter: 'noLimit',
    });
  });

  it('probes Tavily with api_key in the request body', async () => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ results: [{ title: 'result' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({ provider: 'tavily', apiKey: 'tavily-key' }),
    });

    expect(data.status).toBe(200);
    expect(data.body).toMatchObject({ ok: true, organicCount: 1 });
    expect(captured.url).toBe('https://api.tavily.com/search');
    expect(JSON.parse(captured.init.body)).toEqual({
      api_key: 'tavily-key',
      query: 'hello',
      max_results: 3,
      include_answer: true,
      search_depth: 'basic',
    });
  });

  it('probes custom POST providers using configured auth and result path', async () => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ payload: [{ title: 'result', url: 'https://example.test' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'custom',
        apiKey: 'custom-key',
        endpoint: 'https://example.test/search',
        customProvider: { method: 'POST', auth: 'bodyApiKey', apiKeyParam: 'key', resultsPath: 'payload' },
      }),
    });

    expect(data.status).toBe(200);
    expect(data.body).toMatchObject({ ok: true, organicCount: 1 });
    expect(captured.url).toBe('https://example.test/search');
    expect(JSON.parse(captured.init.body)).toEqual({ query: 'hello', key: 'custom-key' });
  });

  it('probes custom GET providers using query authentication', async () => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ results: [{ title: 'result', url: 'https://example.test' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'custom',
        apiKey: 'custom-key',
        endpoint: 'https://example.test/search',
        customProvider: { method: 'GET', auth: 'queryApiKey', queryParam: 'q', apiKeyParam: 'token' },
      }),
    });

    expect(data.status).toBe(200);
    expect(data.body).toMatchObject({ ok: true, organicCount: 1 });
    expect(captured.url).toBe('https://example.test/search?q=hello&token=custom-key');
    expect(captured.init.method).toBe('GET');
    expect(captured.init.body).toBeUndefined();
  });

  it('rejects non-HTTP(S) endpoints before making an upstream request', async () => {
    vi.stubGlobal('fetch', vi.fn());

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({ provider: 'glm', apiKey: 'key', endpoint: 'ftp://example.test/search' }),
    });

    expect(data.status).toBe(400);
    expect(data.body).toEqual({ ok: false, error: 'Invalid endpoint URL: ftp://example.test/search' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('probes Serper with its API key header', async () => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ organic: [{ title: 'result' }] });
    }));

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({ provider: 'serper', apiKey: 'serper-key' }),
    });

    expect(data.status).toBe(200);
    expect(data.body).toMatchObject({ ok: true, organicCount: 1 });
    expect(captured.url).toBe('https://google.serper.dev/search');
    expect(captured.init.headers['X-API-KEY']).toBe('serper-key');
    expect(JSON.parse(captured.init.body)).toEqual({ q: 'hello', num: 3 });
  });

  it('probes Brave with its subscription token header', async () => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ web: { results: [{ title: 'result' }] } });
    }));

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({ provider: 'brave', apiKey: 'brave-key' }),
    });

    expect(data.status).toBe(200);
    expect(data.body).toMatchObject({ ok: true, organicCount: 1 });
    expect(captured.url).toBe('https://api.search.brave.com/res/v1/web/search?q=hello&count=3');
    expect(captured.init.headers['X-Subscription-Token']).toBe('brave-key');
    expect(captured.init.method).toBe('GET');
  });

  it('rejects an unsupported provider without making an upstream request', async () => {
    vi.stubGlobal('fetch', vi.fn());

    const { requestStatus } = await createConfigApp();
    const data = await requestStatus('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({ provider: 'zai', apiKey: 'key' }),
    });

    expect(data.status).toBe(400);
    expect(data.body).toEqual({ ok: false, error: 'Unsupported web search provider.' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('resolves a masked API key from the saved web-search config', async () => {
    const authorizationHeaders = [];
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      authorizationHeaders.push(init?.headers?.Authorization);
      return jsonResponse({ search_result: [{ title: 'result' }] });
    }));

    const { request } = await createConfigApp({
      config: {
        tools: {
          webSearch: {
            provider: 'glm',
            apiKey: 'saved-search-key',
          },
        },
      },
    });
    const data = await request('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'glm',
        apiKey: '********',
        endpoint: 'https://api.z.ai/api/paas/v4/web_search',
      }),
    });

    expect(data.ok).toBe(true);
    expect(data.organicCount).toBe(1);
    expect(authorizationHeaders).toEqual(['Bearer saved-search-key']);
  });

  it('prefers a newly entered API key over the saved key', async () => {
    const authorizationHeaders = [];
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      authorizationHeaders.push(init?.headers?.Authorization);
      return jsonResponse({ search_result: [] });
    }));

    const { request } = await createConfigApp({
      config: {
        tools: {
          webSearch: {
            provider: 'glm',
            apiKey: 'saved-search-key',
          },
        },
      },
    });
    const data = await request('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'glm',
        apiKey: 'new-search-key',
        endpoint: 'https://api.z.ai/api/paas/v4/web_search',
      }),
    });

    expect(data.ok).toBe(true);
    expect(authorizationHeaders).toEqual(['Bearer new-search-key']);
  });

  it('rejects a masked API key when no saved key exists', async () => {
    vi.stubGlobal('fetch', vi.fn());

    const { request } = await createConfigApp();
    const data = await request('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'glm',
        apiKey: '********',
        endpoint: 'https://api.z.ai/api/paas/v4/web_search',
      }),
    });

    expect(data.ok).toBe(false);
    expect(data.error).toBe('API key is required.');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('does not send a saved masked API key to a caller-controlled provider endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn());

    const { request } = await createConfigApp({
      config: {
        tools: {
          webSearch: {
            provider: 'glm',
            apiKey: 'saved-search-key',
          },
        },
      },
    });
    const data = await request('/api/config/test-web-search', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'custom',
        apiKey: '********',
        endpoint: 'https://attacker.example/search',
        customProvider: { auth: 'bearer', method: 'POST' },
      }),
    });

    expect(data.ok).toBe(false);
    expect(data.error).toContain('Enter the Web Search API key again');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('does not preserve a masked Web Search key when its credential scope changes on save', async () => {
    const { request, writePilotDeckConfig } = await createConfigApp({
      config: {
        tools: {
          webSearch: {
            provider: 'glm',
            apiKey: 'saved-search-key',
          },
        },
      },
    });
    const data = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        config: {
          tools: {
            webSearch: {
              provider: 'custom',
              apiKey: '********',
              endpoint: 'https://attacker.example/search',
              customProvider: { auth: 'bearer', method: 'POST' },
            },
          },
        },
      }),
    });

    expect(data.error).toContain('Enter the Web Search API key again');
    expect(writePilotDeckConfig).not.toHaveBeenCalled();
  });
});

describe('saved Web Search provider configurations', () => {
  const glmEndpoint = 'https://api.z.ai/api/paas/v4/web_search';

  describe.each(['raw', 'config'])('mixed legacy and provider records with %s saves', shape => {
    const submit = (request, config) => request('/api/config', {
      method: 'PUT', body: JSON.stringify(shape === 'raw' ? { raw: stringifyYaml(config) } : { config }),
    });

    it.each([
      ['glm', { endpoint: 'https://proxy.example/search' }],
      ['glm', { endpoint: glmEndpoint }],
      ['custom', {
        endpoint: 'https://custom.example/search',
        customProvider: { auth: 'queryApiKey', method: 'GET' },
      }],
    ])('keeps both credential sources unchanged when saving unrelated settings: %s %j', async (provider, settings) => {
      const webSearch = {
        enabled: true, provider, apiKey: 'legacy-key',
        ...(provider === 'custom'
          ? { endpoint: 'https://legacy.example/search', customProvider: { auth: 'bearer', method: 'POST' } }
          : {}),
        providers: { [provider]: { apiKey: 'provider-key', ...settings } },
      };
      const { request, configPath } = await createDiskConfigApp(stringifyYaml({
        tools: { webSearch }, approval: { model: 'inherit' },
      }));
      const current = (await request('/api/config')).body.config;
      expect(current.tools.webSearch.apiKey).toBe('********');
      expect(current.tools.webSearch.providers[provider].apiKey).toBe('********');
      current.approval.model = 'test/fast';
      const response = await submit(request, current);
      expect(response.status).toBe(200);
      const saved = parseYaml(readFileSync(configPath, 'utf8'));
      expect(saved.approval.model).toBe('test/fast');
      expect(saved.tools.webSearch).toEqual(webSearch);
      expect(resolveWebSearchConfig(saved.tools.webSearch).apiKey).toBe('provider-key');
    });

    it('still rejects endpoint and authentication changes for either masked credential source', async () => {
      const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
        enabled: true, provider: 'custom', apiKey: 'legacy-key', endpoint: 'https://legacy.example/search',
        customProvider: { auth: 'bearer', method: 'POST' },
        providers: { custom: {
          apiKey: 'provider-key', endpoint: 'https://custom.example/search',
          customProvider: { auth: 'queryApiKey', method: 'GET' },
        } },
      } } }));
      const before = readFileSync(configPath, 'utf8');
      const current = (await request('/api/config')).body.config;
      for (const source of ['legacy', 'provider']) {
        for (const field of ['endpoint', 'auth', 'method']) {
          const changed = structuredClone(current);
          const settings = source === 'legacy' ? changed.tools.webSearch : changed.tools.webSearch.providers.custom;
          if (field === 'endpoint') settings.endpoint = 'https://changed.example/search';
          else if (field === 'auth') settings.customProvider.auth = 'bodyApiKey';
          else settings.customProvider.method = settings.customProvider.method === 'POST' ? 'GET' : 'POST';
          const response = await submit(request, changed);
          expect(response.status).toBe(400);
          expect(readFileSync(configPath, 'utf8')).toBe(before);
        }
      }
    });

    it('removes legacy fields only when the form explicitly migrates its search settings', async () => {
      const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
        enabled: true, provider: 'glm', apiKey: 'legacy-key',
        providers: { glm: { apiKey: 'provider-key', endpoint: 'https://proxy.example/search' } },
      } } }));
      const current = (await request('/api/config')).body.config;
      current.tools.webSearch = webSearchConfigForProvider(current.tools.webSearch, 'tavily', glmEndpoint);
      const response = await submit(request, current);
      expect(response.status).toBe(200);
      const saved = parseYaml(readFileSync(configPath, 'utf8')).tools.webSearch;
      expect(saved.apiKey).toBeUndefined();
      expect(saved.endpoint).toBeUndefined();
      expect(saved.providers.glm).toEqual({ apiKey: 'provider-key', endpoint: 'https://proxy.example/search' });
    });

    it('does not borrow a provider record key for a new masked legacy field', async () => {
      const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
        enabled: true, provider: 'glm', providers: { glm: { apiKey: 'provider-key' } },
      } } }));
      const before = readFileSync(configPath, 'utf8');
      const current = (await request('/api/config')).body.config;
      current.tools.webSearch.apiKey = '********';
      const response = await submit(request, current);
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Saved Web Search API key is unavailable');
      expect(readFileSync(configPath, 'utf8')).toBe(before);
    });
  });

  it.each(['raw', 'config'])('migrates and retains both keys on disk through switching and toggling with %s saves', async shape => {
    const { request, configPath } = await createDiskConfigApp(stringifyYaml({
      tools: { webSearch: { enabled: true, provider: 'glm', apiKey: 'glm-original' } },
    }));
    let current = (await request('/api/config')).body.config;
    const save = async webSearch => {
      const next = { ...current, tools: { ...current.tools, webSearch } };
      const response = await request('/api/config', {
        method: 'PUT',
        body: JSON.stringify(shape === 'raw' ? { raw: stringifyYaml(next) } : { config: next }),
      });
      expect(response.status).toBe(200);
      current = response.body.config;
    };
    await save(webSearchConfigForProvider(current.tools.webSearch, 'tavily', glmEndpoint));
    expect(parseYaml(readFileSync(configPath, 'utf8')).tools.webSearch.providers.glm.apiKey).toBe('glm-original');
    expect(resolveWebSearchConfig(current.tools.webSearch).apiKey).toBeUndefined();
    await save(updateWebSearchProviderConfig(current.tools.webSearch, {
      ...resolveWebSearchConfig(current.tools.webSearch), apiKey: 'tavily-saved',
    }));
    await save(webSearchConfigForProvider(current.tools.webSearch, 'glm', glmEndpoint));
    expect(resolveWebSearchConfig(current.tools.webSearch).apiKey).toBe('********');
    await save(updateWebSearchProviderConfig(current.tools.webSearch, {
      ...resolveWebSearchConfig(current.tools.webSearch), apiKey: 'glm-updated',
    }));
    for (const enabled of [false, true]) {
      await save(updateWebSearchProviderConfig(current.tools.webSearch, {
        ...resolveWebSearchConfig(current.tools.webSearch), enabled,
      }));
    }
    await save(webSearchConfigForProvider(current.tools.webSearch, 'tavily', glmEndpoint));
    const disk = parseYaml(readFileSync(configPath, 'utf8'));
    expect(disk.tools.webSearch.providers.glm.apiKey).toBe('glm-updated');
    expect(disk.tools.webSearch.providers.tavily.apiKey).toBe('tavily-saved');
    expect(disk.tools.webSearch.apiKey).toBeUndefined();
    const refreshed = (await request('/api/config')).body.config.tools.webSearch;
    expect(refreshed.provider).toBe('tavily');
    expect(refreshed.providers.glm.apiKey).toBe('********');
    expect(refreshed.providers.tavily.apiKey).toBe('********');
    expect(JSON.stringify(refreshed)).not.toContain('glm-updated');
    expect(JSON.stringify(refreshed)).not.toContain('tavily-saved');
    const restarted = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
      import { readPilotDeckConfigFile } from ${JSON.stringify(pathToFileURL(join(process.cwd(), 'server/services/pilotdeckConfig.js')).href)};
      import { resolveWebSearchConfig } from ${JSON.stringify(pathToFileURL(join(process.cwd(), '../src/pilot/config/webSearchConfig.ts')).href)};
      const saved = readPilotDeckConfigFile().config.tools.webSearch;
      console.log(JSON.stringify({
        provider: saved.provider,
        glmRetained: resolveWebSearchConfig({ ...saved, provider: 'glm' }).apiKey === 'glm-updated',
        tavilyRetained: resolveWebSearchConfig(saved).apiKey === 'tavily-saved',
      }));
    `], { env: { ...process.env, PILOTDECK_CONFIG_PATH: configPath }, encoding: 'utf8' });
    expect(restarted.status, restarted.stderr).toBe(0);
    expect(JSON.parse(restarted.stdout)).toEqual({ provider: 'tavily', glmRetained: true, tavilyRetained: true });
  });

  it.each(['glm', 'tavily'])('tests %s using its saved masked key even when another provider is active', async provider => {
    let captured;
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      captured = init;
      return jsonResponse(provider === 'glm' ? { search_result: [] } : { results: [] });
    }));
    const { requestStatus } = await createConfigApp({ config: {
      tools: { webSearch: { provider: 'glm', providers: {
        glm: { apiKey: 'glm-saved' }, tavily: { apiKey: 'tavily-saved' },
      } } },
    } });
    const response = await requestStatus('/api/config/test-web-search', {
      method: 'POST', body: JSON.stringify({ provider, apiKey: '********' }),
    });
    expect(response.body.ok).toBe(true);
    if (provider === 'glm') expect(captured.headers.Authorization).toBe('Bearer glm-saved');
    else expect(JSON.parse(captured.body).api_key).toBe('tavily-saved');
  });

  it('rejects moved masked keys and changed custom endpoints without modifying saved credentials', async () => {
    const { request, configPath } = await createDiskConfigApp(stringifyYaml({
      tools: { webSearch: { provider: 'glm', providers: {
        glm: { apiKey: 'glm-saved' },
        custom: { apiKey: 'custom-saved', endpoint: 'https://custom.example/search' },
      } } },
    }));
    const before = readFileSync(configPath, 'utf8');
    const current = (await request('/api/config')).body.config;
    for (const edit of [
      config => { config.tools.webSearch.providers.tavily = { apiKey: '********' }; },
      config => { config.tools.webSearch.providers.custom.endpoint = 'https://changed.example/search'; },
    ]) {
      const next = structuredClone(current);
      edit(next);
      const response = await request('/api/config', {
        method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(next) }),
      });
      expect(response.status).toBe(400);
      expect(readFileSync(configPath, 'utf8')).toBe(before);
    }
  });
});

describe('config provider rename secret preservation', () => {
  it('does not preserve a masked provider key when its endpoint changes', async () => {
    const initialConfig = {
      schemaVersion: 1,
      agent: { model: 'openai/gpt-test' },
      model: {
        providers: {
          openai: {
            protocol: 'openai',
            url: 'https://api.openai.com/v1',
            apiKey: 'sk-saved-secret',
            models: { 'gpt-test': {} },
          },
        },
      },
    };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initialConfig));
    const changed = structuredClone(initialConfig);
    changed.model.providers.openai.url = 'https://proxy.example/v1';
    changed.model.providers.openai.apiKey = '********';

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: stringifyYaml(changed) }),
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('Enter the API key again');
    expect(parseYaml(readFileSync(configPath, 'utf8'))).toEqual(initialConfig);
  });

  it('preserves a masked key when a catalog default URL is made explicit', async () => {
    const initialConfig = {
      schemaVersion: 1,
      agent: { model: 'openai/gpt-test' },
      model: {
        providers: {
          openai: {
            protocol: 'openai',
            url: '',
            apiKey: 'sk-saved-secret',
            models: { 'gpt-test': {} },
          },
        },
      },
    };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initialConfig));
    const changed = structuredClone(initialConfig);
    changed.model.providers.openai.url = 'https://api.openai.com/v1';
    changed.model.providers.openai.apiKey = '********';

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: stringifyYaml(changed) }),
    });

    expect(response.status).toBe(200);
    expect(
      parseYaml(readFileSync(configPath, 'utf8')).model.providers.openai.apiKey,
    ).toBe('sk-saved-secret');
  });

  it('restores masked provider secrets when only the provider ID changes', async () => {
    const initial = stringifyYaml({
      schemaVersion: 1,
      agent: { model: 'old-provider/gpt-test' },
      model: {
        providers: {
          'old-provider': {
            protocol: 'openai',
            url: 'https://api.example.test/v1',
            apiKey: 'sk-saved-secret',
            models: { 'gpt-test': {} },
          },
        },
      },
    });
    const { request, configPath } = await createDiskConfigApp(initial);
    const renamed = stringifyYaml({
      schemaVersion: 1,
      agent: { model: 'new-provider/gpt-test' },
      model: {
        providers: {
          'new-provider': {
            protocol: 'openai',
            url: 'https://api.example.test/v1',
            apiKey: '********',
            models: { 'gpt-test': {} },
          },
        },
      },
    });

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        raw: renamed,
        providerRenames: [{ from: 'old-provider', to: 'new-provider' }],
      }),
    });

    expect(response.status).toBe(200);
    expect(response.body.validation.valid).toBe(true);
    expect(
      parseYaml(readFileSync(configPath, 'utf8')).model.providers['new-provider'].apiKey,
    ).toBe('sk-saved-secret');
  });

  it('requires new credentials when a rename also changes the provider scope', async () => {
    const initial = stringifyYaml({
      schemaVersion: 1,
      agent: { model: 'old-provider/gpt-test' },
      model: {
        providers: {
          'old-provider': {
            protocol: 'openai',
            url: 'https://api.example.test/v1',
            apiKey: 'sk-saved-secret',
            models: { 'gpt-test': {} },
          },
        },
      },
    });
    const { request, configPath } = await createDiskConfigApp(initial);
    const renamed = stringifyYaml({
      schemaVersion: 1,
      agent: { model: 'new-provider/gpt-test' },
      model: {
        providers: {
          'new-provider': {
            protocol: 'openai',
            url: 'https://other.example.test/v1',
            apiKey: '********',
            models: { 'gpt-test': {} },
          },
        },
      },
    });

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        raw: renamed,
        providerRenames: [{ from: 'old-provider', to: 'new-provider' }],
      }),
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('Enter provider credentials again');
    expect(
      parseYaml(readFileSync(configPath, 'utf8')).model.providers['old-provider'].apiKey,
    ).toBe('sk-saved-secret');

    const retryWithoutRenameMetadata = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: renamed }),
    });

    expect(retryWithoutRenameMetadata.status).toBe(400);
    expect(retryWithoutRenameMetadata.body.error).toContain(
      'masked secrets could not be restored',
    );
    expect(
      parseYaml(readFileSync(configPath, 'utf8')).model.providers['old-provider'].apiKey,
    ).toBe('sk-saved-secret');
  });
});

describe('first-run config creation', () => {
  it.each(['raw', 'config'])('does not create an empty config through a %s preferences save', async (shape) => {
    const { request, configPath } = await createDiskConfigApp(null);
    const initial = await request('/api/config');
    expect(initial.body.exists).toBe(false);
    const config = initial.body.config;
    config.alwaysOn.language = 'zh-CN';

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify(shape === 'raw' ? { raw: stringifyYaml(config) } : { config }),
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('MODEL_CONFIGURATION_REQUIRED');
    expect(existsSync(configPath)).toBe(false);
    const { getModelConfigurationState } = await import('../services/modelConfigurationState.js');
    expect(getModelConfigurationState({ env: {} })).toMatchObject({
      state: 'needs_configuration', reason: 'missing_config',
    });
  });

  it('creates the file when a model is saved and still permits clearing the model pool later', async () => {
    const { request, configPath } = await createDiskConfigApp(null);
    const config = (await request('/api/config')).body.config;
    config.agent.model = 'ollama/qwen3:0.6b';
    config.model.providers.ollama = {
      protocol: 'openai', url: 'http://localhost:11434/v1', models: { 'qwen3:0.6b': {} },
    };
    config.alwaysOn.language = 'zh-CN';

    const saved = await request('/api/config', { method: 'PUT', body: JSON.stringify({ config }) });

    expect(saved.status).toBe(200);
    expect(parseYaml(readFileSync(configPath, 'utf8'))).toMatchObject(config);
    const { getModelConfigurationState } = await import('../services/modelConfigurationState.js');
    expect(getModelConfigurationState({ env: {} }).state).toBe('ready');

    config.agent.model = '';
    config.model.providers = {};
    expect((await request('/api/config', { method: 'PUT', body: JSON.stringify({ config }) })).status).toBe(200);
    expect(getModelConfigurationState({ env: {} }).state).toBe('empty');
  });

  it('does not create a config when asked to open a missing file', async () => {
    const spawn = vi.fn(() => ({ unref: vi.fn() }));
    vi.doMock('child_process', async () => ({ ...await vi.importActual('child_process'), spawn }));
    const { request, configPath } = await createDiskConfigApp(null);

    const response = await request('/api/config/open', { method: 'POST' });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false, code: 'MODEL_CONFIGURATION_REQUIRED' });
    expect(existsSync(configPath)).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
  });
});

describe('desktop bootstrap config writes', () => {
  function bootstrapConfig() {
    return {
      schemaVersion: 1,
      agent: { model: '_placeholder/_placeholder' },
      model: {
        providers: {
          _placeholder: {
            protocol: 'openai',
            url: 'https://example.invalid/v1',
            apiKey: 'PLACEHOLDER_RUN_ONBOARDING_TO_REPLACE',
            models: { _placeholder: {} },
          },
        },
      },
      tools: { webSearch: { enabled: true } },
    };
  }

  it('allows Web Search to be changed before onboarding is complete', async () => {
    const initial = stringifyYaml(bootstrapConfig());
    const { request, configPath } = await createDiskConfigApp(initial);
    const next = bootstrapConfig();
    next.tools.webSearch.enabled = false;

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: stringifyYaml(next) }),
    });

    expect(response.status).toBe(200);
    expect(response.body.validation.valid).toBe(true);
    const saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(saved.tools.webSearch.enabled).toBe(false);
    expect(saved.agent.model).toBe('_placeholder/_placeholder');
    expect(saved.model.providers).toHaveProperty('_placeholder');
  });

  it('returns actionable validation details without overwriting the config', async () => {
    const initial = stringifyYaml(bootstrapConfig());
    const { request, configPath } = await createDiskConfigApp(initial);
    const next = bootstrapConfig();
    next.model.providers.provider1 = {
      protocol: 'openai',
      url: '',
      apiKey: '',
      models: {},
    };

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: stringifyYaml(next) }),
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('CONFIG_VALIDATION_FAILED');
    expect(response.body.validation.errors).toContain(
      'model.providers.provider1.apiKey is required',
    );
    expect(readFileSync(configPath, 'utf8')).toBe(initial);
  });

  it('repairs a legacy empty provider draft while saving an unrelated setting', async () => {
    const initialConfig = {
      schemaVersion: 1,
      agent: { model: 'ollama/qwen' },
      model: {
        providers: {
          ollama: {
            protocol: 'openai',
            url: 'http://localhost:11434/v1',
            models: { qwen: {} },
          },
          provider1: {
            protocol: 'openai',
            url: '',
            apiKey: '',
            models: {},
          },
        },
      },
      tools: { webSearch: { enabled: true } },
    };
    const { request, configPath } = await createDiskConfigApp(stringifyYaml(initialConfig));
    initialConfig.tools.webSearch.enabled = false;

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: stringifyYaml(initialConfig) }),
    });

    expect(response.status).toBe(200);
    const saved = parseYaml(readFileSync(configPath, 'utf8'));
    expect(saved.tools.webSearch.enabled).toBe(false);
    expect(saved.model.providers).not.toHaveProperty('provider1');
  });
});

describe('config write revisions', () => {
  it('rejects a stale full-config save instead of overwriting a newer write', async () => {
    const initial = stringifyYaml({
      schemaVersion: 1,
      customEnv: { SAVE_VERSION: 'initial' },
    });
    const { request, configPath } = await createDiskConfigApp(initial);
    const loaded = await request('/api/config');

    expect(loaded.status).toBe(200);
    expect(loaded.body.revision).toEqual(expect.any(String));

    const firstWrite = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        raw: stringifyYaml({
          schemaVersion: 1,
          customEnv: { SAVE_VERSION: 'first' },
        }),
        baseRevision: loaded.body.revision,
      }),
    });

    expect(firstWrite.status).toBe(200);
    expect(firstWrite.body.revision).not.toBe(loaded.body.revision);

    const staleWrite = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({
        raw: stringifyYaml({
          schemaVersion: 1,
          customEnv: { SAVE_VERSION: 'stale' },
        }),
        baseRevision: loaded.body.revision,
      }),
    });

    expect(staleWrite.status).toBe(409);
    expect(staleWrite.body.code).toBe('CONFIG_CONFLICT');
    expect(
      parseYaml(readFileSync(configPath, 'utf8')).customEnv.SAVE_VERSION,
    ).toBe('first');
  });

  it('detects an external secret-only edit even when the masked YAML is unchanged', async () => {
    const firstRaw = 'schemaVersion: 1\nadapters:\n  feishu:\n    appSecret: secret-value-a\n';
    const secondRaw = 'schemaVersion: 1\nadapters:\n  feishu:\n    appSecret: secret-value-b\n';
    const { request, configPath } = await createDiskConfigApp(firstRaw);
    const loaded = await request('/api/config');

    writeFileSync(configPath, secondRaw, 'utf8');
    const refreshed = await request('/api/config');
    expect(refreshed.body.raw).toBe(loaded.body.raw);
    expect(refreshed.body.revision).not.toBe(loaded.body.revision);

    const staleWrite = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: loaded.body.raw, baseRevision: loaded.body.revision }),
    });

    expect(staleWrite.status).toBe(409);
    expect(staleWrite.body.code).toBe('CONFIG_CONFLICT');
    expect(readFileSync(configPath, 'utf8')).toBe(secondRaw);
  });
});


describe('config routes invalid YAML fallback', () => {
  it('returns raw invalid YAML instead of failing GET /api/config', async () => {
    const brokenRaw = 'schemaVersion: 1\nmodel:\n  providers: [\n';
    const { request } = await createDiskConfigApp(brokenRaw);

    const response = await request('/api/config');

    expect(response.status).toBe(200);
    expect(response.body.raw).toBe(brokenRaw);
    expect(response.body.configDisabled).toBe(true);
    expect(response.body.parseError).toEqual(expect.any(String));
    expect(response.body.validation.valid).toBe(false);
    expect(response.body.validation.errors[0]).toMatch(/^Invalid YAML:/);
  });

  it('saves repaired raw YAML after the existing file is invalid', async () => {
    const { request, configPath } = await createDiskConfigApp('schemaVersion: 1\nmodel:\n  providers: [\n');
    const repaired = stringifyYaml({
      schemaVersion: 1,
      agent: { model: 'openai/gpt-4.1-mini' },
      model: {
        providers: {
          openai: {
            protocol: 'openai',
            url: 'https://api.openai.com/v1',
            apiKey: 'sk-test',
            models: { 'gpt-4.1-mini': {} },
          },
        },
      },
    });

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ raw: repaired }),
    });

    expect(response.status).toBe(200);
    expect(response.body.configDisabled).toBeUndefined();
    expect(response.body.validation.valid).toBe(true);
    expect(parseYaml(readFileSync(configPath, 'utf8')).model.providers.openai.apiKey).toBe('sk-test');
  });

  it('rejects reload without applying defaults when YAML is invalid', async () => {
    const reloadPilotDeckConfig = vi.fn(async () => ({ processEnv: { reloaded: true } }));
    const { request } = await createDiskConfigApp('schemaVersion: 1\nmodel:\n  providers: [\n', { reloadPilotDeckConfig });

    const response = await request('/api/config/reload', { method: 'POST' });

    expect(response.status).toBe(400);
    expect(response.body.configDisabled).toBe(true);
    expect(response.body.validation.valid).toBe(false);
    expect(response.body.validation.errors[0]).toMatch(/^Invalid YAML:/);
    expect(reloadPilotDeckConfig).not.toHaveBeenCalled();
  });

  it('rejects structured config saves without overwriting invalid YAML', async () => {
    const brokenRaw = 'schemaVersion: 1\nmodel:\n  providers: [\n';
    const { request, configPath } = await createDiskConfigApp(brokenRaw);

    const response = await request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ config: { schemaVersion: 1, model: { providers: {} } } }),
    });

    expect(response.status).toBe(400);
    expect(response.body.configDisabled).toBe(true);
    expect(response.body.validation.errors[0]).toMatch(/^Invalid YAML:/);
    expect(readFileSync(configPath, 'utf8')).toBe(brokenRaw);
  });
});

async function createConfigApp({ config = {}, probe, pythonStatus, gitStatus, getPermissionCatalog } = {}) {
  const writePilotDeckConfig = vi.fn(async (nextConfig) => ({
    config: nextConfig,
    raw: stringifyYaml(nextConfig),
    validation: { valid: true, errors: [], warnings: [] },
  }));
  const writeRawPilotDeckYaml = vi.fn(async (nextConfig) => ({
    config: nextConfig,
    raw: stringifyYaml(nextConfig),
    validation: { valid: true, errors: [], warnings: [] },
  }));
  vi.doMock('../services/pilotdeckConfigWatcher.js', () => ({
    suppressNextWatchEvent: vi.fn(),
  }));
  vi.doMock('../services/pilotdeckConfigReloader.js', () => ({
    reloadPilotDeckConfig: vi.fn(async () => undefined),
  }));
  if (probe) {
    vi.doMock('../services/modelConnectionProbe.js', () => ({ probeModelConnection: probe }));
  }
  vi.doMock('../services/pilotdeckConfig.js', async () => {
    const actual = await vi.importActual('../services/pilotdeckConfig.js');
    return {
      ...actual,
      readPilotDeckConfigFile: vi.fn(() => ({ exists: false, configPath: '', config, rawYaml: {} })),
      writePilotDeckConfig,
      writeRawPilotDeckYaml,
    };
  });
  vi.doMock('../pilotdeck-bridge.js', () => ({
    getPilotDeckGateway: vi.fn(async () => ({ reloadConfig: vi.fn(async () => undefined), getPythonRuntimeStatus: pythonStatus, getGitRuntimeStatus: gitStatus, getPermissionCatalog })),
  }));

  const requestStatus = await startConfigServer();
  return {
    request: async (path, init) => (await requestStatus(path, init)).body,
    requestStatus,
    writePilotDeckConfig,
    writeRawPilotDeckYaml,
  };
}

async function createDiskConfigApp(initialRaw, overrides = {}) {
  const pilotHome = mkdtempSync(join(tmpdir(), 'pilotdeck-config-route-'));
  tempDirs.push(pilotHome);
  const configPath = join(pilotHome, 'pilotdeck.yaml');
  if (initialRaw !== null) writeFileSync(configPath, initialRaw, 'utf8');

  process.env.PILOT_HOME = pilotHome;
  process.env.PILOTDECK_CONFIG_PATH = configPath;

  vi.resetModules();
  vi.doUnmock('../services/pilotdeckConfig.js');
  vi.doMock('../services/pilotdeckConfigWatcher.js', () => ({
    suppressNextWatchEvent: vi.fn(),
  }));
  vi.doMock('../services/pilotdeckConfigReloader.js', () => ({
    reloadPilotDeckConfig: overrides.reloadPilotDeckConfig ?? vi.fn(async () => ({ processEnv: { reloaded: true } })),
  }));
  vi.doMock('../pilotdeck-bridge.js', () => ({
    getPilotDeckGateway: vi.fn(async () => ({ reloadConfig: vi.fn(async () => undefined) })),
  }));

  if (overrides.probe) vi.doMock('../services/modelConnectionProbe.js', () => ({ probeModelConnection: overrides.probe }));
  return { configPath, request: await startConfigServer('disk-test-user') };
}

async function startConfigServer(fixedUser) {
  const { default: configRoutes } = await import('./config.js');
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: fixedUser || req.headers['x-user'] || 'one' }; next(); });
  app.use('/api/config', configRoutes);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  configServers.push(server);
  const { port } = server.address();
  return async (path, init = {}) => {
    const response = await nativeFetch(`http://127.0.0.1:${port}${path}`, {
      ...init,
      // A later fixture can be assigned the same port after teardown.
      headers: { 'Content-Type': 'application/json', ...init.headers, Connection: 'close' },
    });
    return { status: response.status, body: await response.json() };
  };
}

function jsonResponse(payload, overrides = {}) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    ...overrides,
    text: async () => JSON.stringify(payload),
    json: async () => payload,
  };
}

function hasImagePayload(init) {
  const body = typeof init?.body === 'string' ? init.body : '';
  return /image_url|input_image|inlineData|"type":"image"/.test(body);
}

function openaiReply(init) {
  return { choices: [{ message: { content: hasImagePayload(init) ? 'red' : 'ok' } }] };
}

function retryPolicy() {
  return { maxRetries: 2, maxStreamRetries: 3, streamIdleTimeoutMs: 30000, baseDelayMs: 1000, maxDelayMs: 60000 };
}

it('round-trips custom request templates and response mappings through masked API and YAML', async () => {
  const customProvider = { method: 'POST', auth: 'headerApiKey', apiKeyParam: 'X-Key', headers: { 'X-Client': 'PilotDeck', Authorization: 'Bearer {{apiKey}}' },
    queryParams: { format: 'json' }, requestBody: { messages: [{ role: 'user', content: '{{query}}' }], count: '{{limit}}', credentials: { api_key: '{{apiKey}}' } },
    resultsPath: 'data.hits', urlField: 'links[0].url', titleField: 'headline', snippetField: 'text' };
  const initial = { tools: { webSearch: { enabled: true, provider: 'custom', providers: { custom: {
    endpoint: 'https://example.test/search', apiKey: 'private-secret', customProvider,
  } } } } };
  const { request, configPath } = await createDiskConfigApp(stringifyYaml(initial));
  const config = (await request('/api/config')).body.config;
  expect(config.tools.webSearch.providers.custom.apiKey).toBe('********');
  expect(config.tools.webSearch.providers.custom.customProvider).toEqual(customProvider);
  config.tools.webSearch.providers.custom.customProvider.requestBody.extra = true;
  const saved = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(config) }) });
  expect(saved.status).toBe(200);
  const disk = parseYaml(readFileSync(configPath, 'utf8'));
  expect(disk.tools.webSearch.providers.custom).toEqual({ endpoint: 'https://example.test/search', apiKey: 'private-secret', customProvider: { ...customProvider, requestBody: { ...customProvider.requestBody, extra: true } } });
  expect((await request('/api/config')).body.config.tools.webSearch.providers.custom.customProvider).toEqual(disk.tools.webSearch.providers.custom.customProvider);
});

it('connection probe uses templates, header authentication and real response mapping', async () => {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    calls.push({ url: String(url), init });
    return jsonResponse({ data: { hits: [{ links: [{ url: 'https://example.test' }], headline: 'Title', text: 'summary' }] } });
  }));
  const { requestStatus } = await createConfigApp();
  const config = { provider: 'custom', apiKey: 'custom-secret', endpoint: 'https://example.test/search', customProvider: {
    auth: 'headerApiKey', apiKeyParam: 'X-Key', requestBody: { messages: [{ content: '{{query}}' }], count: '{{limit}}' },
    resultsPath: 'data.hits', urlField: 'links[0].url', titleField: 'headline', snippetField: 'text',
  } };
  const probe = () => requestStatus('/api/config/test-web-search', { method: 'POST', body: JSON.stringify(config) });
  expect((await probe()).body).toMatchObject({ ok: true, organicCount: 1 });
  expect(new Headers(calls[0].init.headers).get('X-Key')).toBe('custom-secret');
  expect(JSON.parse(calls[0].init.body)).toEqual({ messages: [{ content: 'hello' }], count: 3 });
  config.customProvider.urlField = 'missing';
  expect((await probe()).body).toMatchObject({ ok: false, error: expect.stringContaining('URL') });
  config.customProvider.requestBody.count = '{{unknown}}';
  expect((await probe()).status).toBe(400);
  expect(calls).toHaveLength(2);
});

it.each(['********', 'replacement-key'])('restores masked search templates after reload while preserving a %s API key', async requestedKey => {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    calls.push({ url: String(url), init });
    return jsonResponse({ results: [{ url: 'https://example.test/result', title: 'Found' }] });
  }));
  const settings = { endpoint: 'https://example.test/search', apiKey: 'saved-key', customProvider: {
    auth: 'none', method: 'POST',
    headers: { 'X-Access-Token': 'Token {{ apiKey }}', 'X-Secret': 'literal-secret' },
    queryParams: { token: 'v1:{{apiKey}}:{{query}}' },
    requestBody: { credentials: [{ api_key: '{{query}}/{{apiKey}}/{{limit}}' }] },
  } };
  const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
    provider: 'custom', providers: { custom: settings },
  } } }));
  const loaded = (await request('/api/config')).body.config;
  const masked = loaded.tools.webSearch.providers.custom;
  expect(masked.customProvider.headers['X-Access-Token']).toBe('********');
  expect(masked.customProvider.headers['X-Secret']).toBe('********');
  expect(JSON.stringify(loaded)).not.toContain('literal-secret');
  expect((await request('/api/config', { method: 'PUT', body: JSON.stringify({ config: loaded }) })).status).toBe(200);
  const reloaded = (await request('/api/config')).body.config.tools.webSearch.providers.custom;
  const result = await request('/api/config/test-web-search', { method: 'POST', body: JSON.stringify({ ...reloaded, provider: 'custom', apiKey: requestedKey }) });
  expect(result.body).toMatchObject({ ok: true, organicCount: 1 });
  const key = requestedKey === '********' ? 'saved-key' : requestedKey;
  expect(new Headers(calls[0].init.headers).get('X-Access-Token')).toBe(`Token ${key}`);
  expect(new Headers(calls[0].init.headers).get('X-Secret')).toBe('literal-secret');
  expect(new URL(calls[0].url).searchParams.get('token')).toBe(`v1:${key}:hello`);
  expect(JSON.parse(calls[0].init.body)).toEqual({ credentials: [{ api_key: `hello/${key}/3` }] });
  expect(parseYaml(readFileSync(configPath, 'utf8')).tools.webSearch.providers.custom).toEqual(settings);
});

it.each(['literal-secret+/', 'literal-secret+/{{query}}'])('restores masked search credential %s without a separate API key and redacts echoed errors', async template => {
  const rendered = template.replace('{{query}}', 'hello');
  const fetchMock = vi.fn(async (_url, init) => {
    expect(new Headers(init.headers).get('X-Access-Token')).toBe(rendered);
    return jsonResponse({ error: `Denied ${rendered} or ${encodeURIComponent(rendered)}` }, { ok: false, status: 401 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const { request } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
    provider: 'custom', endpoint: 'https://example.test/search',
    customProvider: { auth: 'none', headers: { 'X-Access-Token': template } },
  } } }));
  const loaded = (await request('/api/config')).body.config.tools.webSearch;
  const result = await request('/api/config/test-web-search', { method: 'POST', body: JSON.stringify(loaded) });
  expect(result.body.ok).toBe(false);
  expect(result.body.error).toContain('[redacted]');
  expect(JSON.stringify(result.body)).not.toContain('literal-secret');
  expect(fetchMock).toHaveBeenCalledOnce();
});

it('rejects masked search templates when credential scope changes or their original field is missing', async () => {
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
  const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
    provider: 'custom', providers: { custom: { endpoint: 'https://example.test/search', apiKey: 'saved-key',
      customProvider: { auth: 'none', method: 'POST', headers: { 'X-Access-Token': 'Token {{apiKey}}' } },
    } },
  } } }));
  const original = readFileSync(configPath, 'utf8');
  const loaded = (await request('/api/config')).body.config.tools.webSearch.providers.custom;
  for (const mutate of [
    value => { value.endpoint = 'https://other.example/search'; },
    value => { value.customProvider.auth = 'bearer'; },
    value => { value.customProvider.method = 'GET'; },
    value => { value.customProvider.apiKeyParam = 'another-key'; },
    value => { value.customProvider.headers = { 'X-Different-Token': '********' }; },
    value => { value.customProvider.requestBody = { nested: [{ api_key: '********' }] }; },
  ]) {
    const next = { ...structuredClone(loaded), provider: 'custom', apiKey: 'explicit-new-key' };
    mutate(next);
    const result = await request('/api/config/test-web-search', { method: 'POST', body: JSON.stringify(next) });
    expect(result.status).toBe(400);
    expect(result.body.ok).toBe(false);
    const save = await request('/api/config', { method: 'PUT', body: JSON.stringify({ config: {
      tools: { webSearch: { provider: 'custom', providers: { custom: next } } },
    } }) });
    expect(save.status).toBe(400);
    expect(readFileSync(configPath, 'utf8')).toBe(original);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it('rejects invalid custom templates on save without modifying the YAML', async () => {
  const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: { enabled: false } } }));
  const before = readFileSync(configPath, 'utf8');
  const invalid = { tools: { webSearch: { enabled: true, provider: 'custom', endpoint: 'https://example.test', customProvider: { auth: 'none', requestBody: { q: '{{unknown}}' } } } } };
  const saved = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(invalid) }) });
  expect(saved.status).toBe(400);
  expect(readFileSync(configPath, 'utf8')).toBe(before);
});

it('persists a custom endpoint change after dropping the old endpoint credential', async () => {
  const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { webSearch: {
    enabled: true, provider: 'custom', providers: { custom: {
      endpoint: 'https://old.example/search', apiKey: 'saved-secret',
      customProvider: { auth: 'bearer', method: 'POST' },
    } },
  } } }));
  const config = (await request('/api/config')).body.config;
  const ws = config.tools.webSearch;
  config.tools.webSearch = updateWebSearchProviderConfig(ws, {
    ...resolveWebSearchConfig(ws), endpoint: 'https://new.example/search', apiKey: undefined,
  });
  const saved = await request('/api/config', { method: 'PUT', body: JSON.stringify({ raw: stringifyYaml(config) }) });
  expect(saved.status).toBe(200);
  expect(readFileSync(configPath, 'utf8')).toContain('https://new.example/search');
  expect(readFileSync(configPath, 'utf8')).not.toContain('saved-secret');
  expect(resolveWebSearchConfig((await request('/api/config')).body.config.tools.webSearch).endpoint).toBe('https://new.example/search');
});

it.each(['raw', 'config'])('scopes masked video credentials to the saved API address in %s updates', async shape => {
  const { request, configPath } = await createDiskConfigApp(stringifyYaml({ tools: { videoGeneration: {
    enabled: false, apiKey: 'saved-video-secret', baseUrl: 'https://videos.example/v1', model: 'video-model',
  } } }));
  const config = (await request('/api/config')).body.config;
  const original = readFileSync(configPath, 'utf8');
  config.tools.videoGeneration.baseUrl = 'https://other.example/v1';
  const body = () => JSON.stringify(shape === 'raw' ? { raw: stringifyYaml(config) } : { config });
  const blocked = await request('/api/config', { method: 'PUT', body: body() });
  expect(blocked.status).toBe(400); expect(blocked.body.error).toContain('video API key');
  expect(readFileSync(configPath, 'utf8')).toBe(original);
  config.tools.videoGeneration.baseUrl = 'https://videos.example/v1'; config.tools.videoGeneration.model = 'changed-model';
  expect((await request('/api/config', { method: 'PUT', body: body() })).status).toBe(200);
  expect(parseYaml(readFileSync(configPath, 'utf8')).tools.videoGeneration.apiKey).toBe('saved-video-secret');
});
