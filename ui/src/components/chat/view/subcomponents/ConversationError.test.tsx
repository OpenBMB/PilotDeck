// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it } from 'vitest';
import { createTestI18n } from '../../../../i18n/testInstance';
import MessageRow from '../MessageRow';
import MessageComponent from './MessageComponent';
import ConversationError from './ConversationError';
import { conversationError } from '../../utils/conversationErrors';

afterEach(cleanup);
it.each([
  ['401 invalid_api_key', 'auth'], ['429 insufficient_quota', 'billing'],
  ['429 Too Many Requests', 'rateLimit'], ['context_length_exceeded', 'context'],
  ['413 Request Entity Too Large', 'payload'], ['content_filter', 'filtered'],
  ['model_not_found', 'model'], ['stream idle timeout', 'timeout'],
  ['ECONNRESET socket hang up', 'network'], ['503 Service Unavailable', 'server'],
  ['Unexpected provider failure', 'generic'],
])('explains %s without displaying the provider response as the summary', async (content, kind) => {
  const i18n = await createTestI18n('zh-CN');
  const t = i18n.getFixedT('zh-CN', 'chat');
  const error = conversationError({ type: 'error', content, timestamp: 0 }, t);
  expect(error.title).toBe(t(`conversationError.${kind}.title`));
  if (kind === 'auth') {
    expect(error.details).toContain('HTTP 401');
    expect(error.details).not.toContain('invalid_api_key');
  } else expect(error.details).toBe(content);
});

it.each(['current', 'legacy'])('keeps raw diagnostic details collapsed in the %s chat renderer', async renderer => {
  const i18n = await createTestI18n();
  const message = { type: 'error', content: 'HTTP 429: provider response\nrequest_id=diagnostic-123\n{"error":"rate_limit"}', timestamp: 0 };
  render(<I18nextProvider i18n={i18n}>{renderer === 'current'
    ? <MessageRow message={message} prevMessageType={null} provider="pilotdeck" selectedProject={null} createDiff={() => []} />
    : <MessageComponent message={message} prevMessageType={null} provider="pilotdeck" createDiff={() => []} />}</I18nextProvider>);
  expect(screen.getByRole('alert').textContent).toContain('The model service is limiting requests');
  const disclosure = document.querySelector('details')!;
  expect(disclosure.open).toBe(false);
  expect(disclosure.querySelector('pre')!.textContent).toBe(message.content);
  fireEvent.click(screen.getByText('Error details'));
  expect(disclosure.open).toBe(true);
  expect(disclosure.querySelector('pre')!.textContent).toContain('diagnostic-123');
});

it('keeps an unrecognized echoed credential out of authentication diagnostics', async () => {
  const i18n = await createTestI18n();
  const error = conversationError({ type: 'error', timestamp: 0, errorCode: 'AUTH',
    content: '401 Incorrect API key provided: secret-with-no-known-prefix',
    details: { request: { apiKey: 'another-private-value' } } }, i18n.getFixedT('en', 'chat'));
  expect(error.code).toBe('AUTH');
  expect(error.details).toContain('HTTP 401');
  expect(JSON.stringify(error)).not.toMatch(/secret-with-no-known-prefix|another-private-value/);
});

it('redacts credentials in non-auth diagnostics while preserving the request ID', async () => {
  const i18n = await createTestI18n();
  const content = '503 request_id=trace-123\nAuthorization: Bearer private-bearer-value\n{"api_key":"private-json-value","password":"private multiword password"}\nhttps://user:private-password@example.invalid/v1?token=private-query-value';
  const error = conversationError({ type: 'error', timestamp: 0, errorCode: 'PROVIDER_UNAVAILABLE', content }, i18n.getFixedT('en', 'chat'));
  expect(error.details).toContain('trace-123');
  expect(error.details).toContain('[redacted]');
  expect(error.details).not.toMatch(/private-bearer-value|private-json-value|private-password|private-query-value|multiword password/);
});

it.each(['', 'chat:'])('keeps classified server explanations and their localized hint with namespace %s', async namespace => {
  const i18n = await createTestI18n('zh-CN');
  const t = i18n.getFixedT('zh-CN', 'chat');
  const error = conversationError({ type: 'error', timestamp: 0, content: 'empty_response',
    contentI18n: { key: `${namespace}agentStatus.emptyResponse.message` }, userHintI18n: { key: `${namespace}agentStatus.emptyResponse.hint` } }, t);
  expect(error.title).toBe(t('agentStatus.emptyResponse.message'));
  expect(error.hint).toBe(t('agentStatus.emptyResponse.hint'));
});

it('keeps namespaced model-request diagnostics behind the friendly summary', async () => {
  const i18n = await createTestI18n();
  const t = i18n.getFixedT('en', 'chat');
  const error = conversationError({ type: 'error', timestamp: 0, content: 'HTTP 429: request_id=trace-123',
    contentI18n: { key: 'chat:agentStatus.modelRequestFailed.message', params: { message: 'raw-provider-response' } },
    userHintI18n: { key: 'chat:agentStatus.modelRequestFailed.actions.rateLimit' } }, t);
  expect(error.title).toBe(t('conversationError.rateLimit.title'));
  expect(error.title).not.toContain('raw-provider-response');
  expect(error.details).toContain('trace-123');
});

it('shows which scheduled-task tool needs authorization and how to respond', async () => {
  const i18n = await createTestI18n('zh-CN');
  const error = conversationError({
    type: 'error', timestamp: 0, content: 'Authorization is required for web_search.',
    errorCode: 'cron_permission_required',
    contentI18n: { key: 'alwaysOn:cron.authorization.required', params: { tool: 'web_search' } },
    userHintI18n: { key: 'alwaysOn:cron.authorization.retry' },
  }, i18n.getFixedT('zh-CN', 'chat'));
  expect(error.title).toBe('工具 web_search 需要授权。');
  expect(error.hint).toContain('立即运行');
});

it.each([
  ['agentStatus.toolCallRecoveryExhausted.message', undefined, '模型返回的工具参数不完整'],
  ['conversationError.toolCall.title', 5, '模型返回的工具参数不完整'],
  ['conversationError.invalidToolCall.title', 2, '模型返回的工具参数格式有误'],
])('explains tool recovery from %s and shows the actual retry count when available', async (key, retryCount, title) => {
  const i18n = await createTestI18n('zh-CN');
  const content = 'Recovered tool call still looked repaired/truncated after max-output recovery was exhausted.';
  render(<I18nextProvider i18n={i18n}><ConversationError message={{ type: 'error', timestamp: 0, content,
    contentI18n: { key: `chat:${key}`, params: { message: content, retryCount } } }} /></I18nextProvider>);
  const summary = screen.getByRole('alert').querySelector('p')!.textContent!;
  expect(summary).toContain(title);
  expect(summary).not.toContain(content);
  if (retryCount) expect(summary).toContain(`已重试 ${retryCount} 次`);
  else expect(summary).not.toContain('已重试');
  expect(document.querySelector('details pre')!.textContent).toContain(content);
});

it.each([
  [{ reason: 'stream_interrupted' }, 'stream'],
  [{ reason: 'unknown_finish' }, 'unknownFinish'],
  [{ modelErrorCode: 'server_error', status: 502 }, 'server'],
  [{ modelErrorCode: 'dns_error' }, 'network'],
  [{ modelErrorCode: 'max_output_reached' }, 'outputLimit'],
])('classifies the provider diagnostic independently of appended advice', async (fields, kind) => {
  const i18n = await createTestI18n();
  const t = i18n.getFixedT('en', 'chat');
  const error = conversationError({ type: 'error', timestamp: 0, content: 'Unexpected EOF.\n\nAction: Check network and timeout.',
    contentI18n: { key: 'chat:agentStatus.modelRequestFailed.message', params: {
      providerMessage: 'Unexpected EOF.', retryCount: 3, ...fields,
    } } }, t);
  expect(error.title).toBe(t(`conversationError.${kind}.title`));
  expect(error.retryCount).toBe(3);
});
