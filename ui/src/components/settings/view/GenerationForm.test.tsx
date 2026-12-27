// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import en from '../../../i18n/locales/en/settings.json';
import zh from '../../../i18n/locales/zh-CN/settings.json';
import { ImageGenerationForm } from './imageGeneration';
import { VideoGenerationForm } from './videoGeneration';
import type { PilotDeckConfig } from './modelPool/types';

const fetchGeneration = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/api', () => ({ authenticatedFetch: fetchGeneration }));
vi.unmock('react-i18next');
vi.unmock('lucide-react');
afterEach(() => { cleanup(); fetchGeneration.mockReset(); });
const base = { agent: { model: 'test/model' }, model: { providers: {} } } as PilotDeckConfig;

describe.each([
  { kind: 'image', key: 'imageGeneration', Form: ImageGenerationForm, missingModel: '请填写图像模型名称。' },
  { kind: 'video', key: 'videoGeneration', Form: VideoGenerationForm, missingModel: '请填写视频模型名称。' },
] as const)('$kind generation', ({ kind, key, Form, missingModel }) => {
  const model = `${kind}-model`;
  const configured = (enabled = false): PilotDeckConfig => ({ ...base, tools: { [key]: {
    enabled, apiKey: '********', baseUrl: `https://${kind}s.example/v1`, model,
  } } });
  async function form(config = configured(), change = vi.fn(), lng = 'zh-CN') {
    const i18n = createInstance();
    await i18n.init({ lng, defaultNS: 'settings', resources: { en: { settings: en }, 'zh-CN': { settings: zh } }, interpolation: { escapeValue: false } });
    const element = (next: PilotDeckConfig) => <I18nextProvider i18n={i18n}><Form config={next} onChange={change} /></I18nextProvider>;
    const view = render(element(config));
    return { ...view, change, rerenderConfig: (next: PilotDeckConfig) => view.rerender(element(next)) };
  }

  it('defaults off, exposes editable fields without an edit button, and explains missing fields on enable', async () => {
    const { change } = await form(base);
    const toggle = screen.getByRole('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.hasAttribute('disabled')).toBe(false);
    expect(screen.getByLabelText('API 密钥').hasAttribute('disabled')).toBe(false);
    expect(screen.getByLabelText('API 地址').hasAttribute('disabled')).toBe(false);
    expect(screen.getByLabelText('模型名称').hasAttribute('disabled')).toBe(false);
    expect(screen.queryByRole('button', { name: '编辑' })).toBeNull();
    expect(screen.queryByText(/默认关闭/)).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('请填写 API 密钥。')).toBeTruthy();
    expect(screen.getByText(missingModel)).toBeTruthy();
    expect(change).not.toHaveBeenCalled();
  });

  it('saves directly edited fields while off and preserves the saved masked key', async () => {
    const { change } = await form();
    fireEvent.change(screen.getByLabelText('模型名称'), { target: { value: ' another-model ' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(change.mock.calls[0][0].tools[key]).toMatchObject({ enabled: false, apiKey: '********', model: 'another-model' });
  });

  it('enables the visible configuration and can always turn off despite an incomplete draft', async () => {
    const view = await form();
    fireEvent.change(screen.getByLabelText('模型名称'), { target: { value: 'new-model' } });
    fireEvent.click(screen.getByRole('switch'));
    expect(view.change.mock.calls[0][0].tools[key]).toMatchObject({ enabled: true, model: 'new-model' });
    await waitFor(() => expect(screen.getByRole('switch').hasAttribute('disabled')).toBe(false));
    view.rerenderConfig(configured(true));
    fireEvent.change(screen.getByLabelText('模型名称'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('switch'));
    expect(view.change.mock.calls[1][0].tools[key]).toMatchObject({ enabled: false, model });
    await waitFor(() => expect(screen.getByRole('switch').hasAttribute('disabled')).toBe(false));
    view.rerenderConfig(configured(false));
    expect((screen.getByLabelText('模型名称') as HTMLInputElement).value).toBe('');
  });

  it.each(['en', 'zh-CN'])('tests unsaved values while disabled and renders success in %s', async lng => {
    fetchGeneration.mockResolvedValue({ ok: true, json: async () => ({ ok: true, latencyMs: 1250 }) });
    const { change } = await form(configured(), vi.fn(), lng);
    fireEvent.change(screen.getByLabelText(lng === 'en' ? 'Model' : '模型名称'), { target: { value: 'draft-model' } });
    fireEvent.click(screen.getByRole('button', { name: lng === 'en' ? 'Test connection' : '测试连接' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('1.3'));
    expect(fetchGeneration.mock.calls[0][0]).toBe(`/api/${kind}-generation/test`);
    expect(JSON.parse(fetchGeneration.mock.calls[0][1].body)).toMatchObject({ enabled: false, model: 'draft-model', apiKey: '********' });
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
  });

  it('requires a new key when changing address and allows testing new unsaved credentials', async () => {
    fetchGeneration.mockResolvedValue({ ok: false, json: async () => ({ ok: false, error: 'HTTP 401: invalid key' }) });
    const { change } = await form();
    fireEvent.change(screen.getByLabelText('API 地址'), { target: { value: 'https://other.example/v1' } });
    fireEvent.click(screen.getByRole('button', { name: '测试连接' }));
    expect(screen.getByText('更换 API 地址后，请重新填写密钥。')).toBeTruthy();
    expect(fetchGeneration).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('API 密钥'), { target: { value: 'new-key' } });
    fireEvent.click(screen.getByRole('button', { name: '测试连接' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('HTTP 401'));
    expect(JSON.parse(fetchGeneration.mock.calls[0][1].body)).toMatchObject({ apiKey: 'new-key', baseUrl: 'https://other.example/v1' });
    expect(change).not.toHaveBeenCalled();
  });

  it('aborts an obsolete test and ignores its response after editing the configuration', async () => {
    let resolve!: (value: unknown) => void;
    fetchGeneration.mockImplementation(() => new Promise(done => { resolve = done; }));
    await form();
    fireEvent.click(screen.getByRole('button', { name: '测试连接' }));
    const signal = fetchGeneration.mock.calls[0][1].signal;
    fireEvent.change(screen.getByLabelText('模型名称'), { target: { value: 'different-model' } });
    expect(signal.aborted).toBe(true);
    resolve({ ok: true, json: async () => ({ ok: true, latencyMs: 1000 }) });
    await waitFor(() => expect(screen.getByRole('button', { name: '测试连接' }).hasAttribute('disabled')).toBe(false));
    expect(screen.getByRole('status').textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect((screen.getByLabelText('模型名称') as HTMLInputElement).value).toBe(model);
  });

  if (key === 'videoGeneration') {
    it('saves optional model JSON defaults and blocks malformed parameter objects', async () => {
      const { change, container } = await form();
      fireEvent.click(container.querySelector('summary')!);
      fireEvent.change(screen.getByLabelText('模型参数（可选）'), { target: { value: '{bad json' } });
      fireEvent.click(screen.getByRole('button', { name: '保存' }));
      expect(change).not.toHaveBeenCalled(); expect(screen.getByRole('alert').textContent).toContain('JSON');
      fireEvent.change(screen.getByLabelText('模型参数（可选）'), { target: { value: '{"task":"t2va","aspect_ratio":"16:9"}' } });
      fireEvent.click(screen.getByRole('button', { name: '保存' }));
      expect(change.mock.calls[0][0].tools.videoGeneration.extraParams).toEqual({ task: 't2va', aspect_ratio: '16:9' });
    });
    it('clears a successfully saved JSON formatting draft even when its parsed values are unchanged', async () => {
      const config = configured();
      config.tools!.videoGeneration!.extraParams = { task: 't2va', aspect_ratio: '16:9' };
      await form(config, vi.fn(async () => ({ ok: true as const })));
      fireEvent.change(screen.getByLabelText('模型参数（可选）'), { target: { value: '{"task":"t2va","aspect_ratio":"16:9"}' } });
      fireEvent.click(screen.getByRole('button', { name: '保存' }));
      await waitFor(() => expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(true));
      expect(screen.queryByRole('button', { name: '取消' })).toBeNull();
    });
  }
});
