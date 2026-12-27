// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { createTestI18n } from '../../../../i18n/testInstance';
import PermissionRequestsBanner from './PermissionRequestsBanner';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('keeps automatic review escalations separate even when their rule suggestion is identical', async () => {
  const i18n = await createTestI18n('en');
  const decide = vi.fn();
  const requests = ['timeout', 'scope'].map(reason => ({
    requestId: reason, toolName: 'bash', input: { command: 'pnpm test' }, context: { reviewReason: reason },
  }));
  render(<I18nextProvider i18n={i18n}><PermissionRequestsBanner
    pendingPermissionRequests={requests} handlePermissionDecision={decide} /></I18nextProvider>);
  expect(screen.getByTitle(/Review timed out/)).toBeTruthy();
  expect(screen.getByText(/beyond your request/)).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Allow once' })[0]);
  expect(decide).toHaveBeenCalledWith(['timeout'], { allow: true });
});

it('sends the answer immediately, retains an inert closing seat, then removes it once', async () => {
  const i18n = await createTestI18n('en');
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(0), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  const onDecision = vi.fn();
  const requests = [{ requestId: 'question-1', toolName: 'AskUserQuestion', input: {
    questions: [{ question: 'Choose a route', options: [{ label: 'Continue' }] }],
  } }];
  const pane = (pending = requests) => <I18nextProvider i18n={i18n}><PermissionRequestsBanner
    pendingPermissionRequests={pending} handlePermissionDecision={onDecision} /></I18nextProvider>;
  const view = render(pane());
  const seat = view.container.querySelector('[data-question-seat]')!;
  fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
  fireEvent.click(screen.getByRole('button', { name: /Submit/ }));
  expect(onDecision).toHaveBeenCalledTimes(1);
  expect(onDecision).toHaveBeenCalledWith('question-1', expect.objectContaining({ updatedInput: {
    ...requests[0].input, answers: { 'Choose a route': 'Continue' },
  } }));
  view.rerender(pane([]));
  expect(view.container.querySelector('[data-question-seat]')).toBe(seat);
  expect(seat.getAttribute('data-expanded')).toBe('false');
  expect(seat.hasAttribute('inert')).toBe(true);
  act(() => vi.advanceTimersByTime(220));
  expect(view.container.querySelector('[data-question-seat]')).toBe(seat);
  act(() => vi.advanceTimersByTime(20));
  expect(view.container.querySelector('[data-question-seat]')).toBeNull();
  expect(onDecision).toHaveBeenCalledTimes(1);
});

async function mountRequests(requests: React.ComponentProps<typeof PermissionRequestsBanner>['pendingPermissionRequests'], lang = 'en') {
  const i18n = await createTestI18n(lang);
  const decide = vi.fn();
  const execute = vi.fn();
  const pane = (pending = requests) => <I18nextProvider i18n={i18n}><PermissionRequestsBanner
    pendingPermissionRequests={pending} handlePermissionDecision={decide}
    onPlanExecutionApproved={execute} /></I18nextProvider>;
  const view = render(pane());
  return { decide, execute, update: (pending: typeof requests) => view.rerender(pane(pending)) };
}

const button = (name: string) => screen.getByRole('button', { name });
const command = (requestId: string) => ({
  requestId, toolName: 'bash', context: { proposedRules: ['bash:curl:*'] }, input: { command: 'curl https://example.com/' + requestId, description: 'Read weather' },
});

it.each(['ask_user_question', 'exit_plan_mode'])('confirms %s before rendering its actual dialog', async toolName => {
  const { decide, execute } = await mountRequests([{ requestId: 'gate', toolName, isElicitation: false,
    input: { questions: [{ question: 'Where?', options: [{ label: 'Here' }] }] } }]);
  expect(screen.queryByRole('button', { name: /Here/ })).toBeNull();
  fireEvent.click(button('Allow once'));
  expect(decide).toHaveBeenCalledWith(['gate'], { allow: true });
  expect(execute).not.toHaveBeenCalled();
});

it('offers three direct actions and only persists the rule on Always allow', async () => {
  const { decide } = await mountRequests([command('a')], 'zh-CN');
  expect(screen.getByText('curl https://example.com/a')).toBeTruthy();
  expect(screen.getByRole('heading', { name: '允许执行这条命令吗？' })).toBeTruthy();
  expect(screen.getByText('Read weather')).toBeTruthy();
  expect(screen.queryByText('详情')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getAllByRole('button').map(item => item.textContent)).toEqual(['允许一次', '始终允许', '拒绝']);
  expect(button('始终允许').title).toContain('bash:curl:*');
  fireEvent.click(button('始终允许'));
  expect(decide).toHaveBeenCalledExactlyOnceWith(['a'], { allow: true, saveRules: true });
});

it('uses the whole server proposal even when the first command is cached', async () => {
  const { decide } = await mountRequests([{ ...command('a'), context: { proposedRules: ['bash:npm test', 'bash:pnpm lint'] } }]);
  expect(button('Always allow').title).toContain('bash:npm test\nbash:pnpm lint');
  fireEvent.click(button('Always allow'));
  expect(decide).toHaveBeenCalledExactlyOnceWith(['a'], { allow: true, saveRules: true });
});

it('shows each command and only approves the current batch once', async () => {
  const { decide, update } = await mountRequests([command('a')]);
  expect(button('Always allow').title).toContain('project');
  update([command('a'), command('b')]);
  expect(screen.getByRole('heading', { name: 'Allow these 2 commands?' })).toBeTruthy();
  expect(screen.queryByText('Read weather')).toBeNull();
  expect(screen.getByText('curl https://example.com/a')).toBeTruthy();
  expect(screen.getByText('curl https://example.com/b')).toBeTruthy();
  fireEvent.click(button('Allow all once'));
  expect(decide).toHaveBeenCalledWith(['a', 'b'], { allow: true });
});

it('prevents duplicate persistent grants without adding a notice or details', async () => {
  localStorage.setItem('pilotdeck-settings', JSON.stringify({ allowedTools: ['bash:curl:*'] }));
  try {
    const { decide, update } = await mountRequests([{ ...command('a'), context: { proposedRules: [] } }]);
    expect(screen.queryByText(/allow rule is saved/)).toBeNull();
    expect(screen.queryByText('bash:curl:*')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull();
    expect((button('Always allow') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button('Allow once'));
    expect(decide).toHaveBeenCalledWith(['a'], { allow: true });
    update([{ ...command('b'), context: { reviewReason: 'timeout' } }]);
    expect(screen.getByTitle(/Review timed out/)).toBeTruthy();
  } finally {
    localStorage.removeItem('pilotdeck-settings');
  }
});

it('shows file edits and explicitly saves only the proposed file rule', async () => {
  const { decide } = await mountRequests([{ requestId: 'edit', toolName: 'edit_file', context: { proposedRules: ['edit_file:/reports/week.md'] },
    input: { file_path: '/reports/week.md', old_string: 'Monday', new_string: 'Tuesday' } }], 'zh-CN');
  expect(screen.getByText('/reports/week.md')).toBeTruthy();
  expect(screen.getByText('− Monday')).toBeTruthy();
  expect(screen.getByText('+ Tuesday')).toBeTruthy();
  expect(button('始终允许').title).toContain('edit_file:/reports/week.md');
  fireEvent.click(button('始终允许'));
  expect(decide).toHaveBeenCalledWith(['edit'], { allow: true, saveRules: true });
});

it('disables persistent approval without an applicable directory rule', async () => {
  const { decide } = await mountRequests([{ requestId: 'write', toolName: 'write_file',
    input: { file_path: 'notes.md', content: 'Hello' } }]);
  expect(screen.getByText('notes.md')).toBeTruthy();
  expect((button('Always allow') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button('Allow once'));
  expect(decide).toHaveBeenCalledWith(['write'], { allow: true });
});

it.each(['manual', 'risk', 'scope'])('limits %s handoffs to the current action', async reviewReason => {
  const { decide } = await mountRequests([{ ...command('a'), context: { reviewReason, proposedRules: ['bash:curl:*'] } }]);
  expect((button('Always allow') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button('Deny'));
  expect(decide).toHaveBeenCalledWith(['a'], { allow: false, message: 'User denied tool use' });
});

it('keeps an unknown tool input visible and never grants a rule on a batch denial', async () => {
  const { decide } = await mountRequests(['one', 'two'].map(requestId => ({
    requestId, toolName: 'mcp__demo__lookup', context: { proposedRules: ['mcp__demo__lookup'] }, input: { query: requestId },
  })));
  expect(screen.getByText(/"one"/)).toBeTruthy();
  expect(screen.getByText(/"two"/)).toBeTruthy();
  expect(screen.getAllByText('mcp__demo__lookup')).toHaveLength(2);
  fireEvent.click(button('Deny all'));
  expect(decide).toHaveBeenCalledWith(['one', 'two'], { allow: false, message: 'User denied tool use' });
});

const plan = { requestId: 'plan', toolName: 'ExitPlanModeV2', input: { plan: '1. Read forecast' } };
it('does not execute a plan when collapsing it, cancelling an edit, or sending feedback', async () => {
  const { decide, execute } = await mountRequests([plan]);
  expect(screen.getByText('Read forecast')).toBeTruthy();
  fireEvent.click(button('Collapse'));
  expect(screen.queryByRole('list')).toBeNull();
  fireEvent.click(button('Expand'));
  fireEvent.click(button('Suggest changes'));
  expect((button('Send feedback') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Include wind  ' } });
  fireEvent.click(button('Cancel'));
  expect(decide).not.toHaveBeenCalled();
  fireEvent.click(button('Suggest changes'));
  fireEvent.click(button('Send feedback'));
  expect(decide).toHaveBeenCalledWith('plan', { allow: true, updatedInput: {
    answers: { 'What should happen next?': 'continue_planning' },
    annotations: { 'What should happen next?': { notes: 'Include wind' } },
  } });
  expect(execute).not.toHaveBeenCalled();
});

it('only executes a plan on explicit approval', async () => {
  const { decide, execute } = await mountRequests([plan], 'zh-CN');
  fireEvent.click(button('批准并执行'));
  expect(execute).toHaveBeenCalledOnce();
  expect(decide).toHaveBeenCalledWith('plan', { allow: true, updatedInput: {
    answers: { 'What should happen next?': 'execute_plan' },
  } });
});
