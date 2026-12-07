// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it, vi } from 'vitest';
import { createTestI18n } from '../../../i18n/testInstance';
import { normalizedToChatMessages } from '../hooks/useChatMessages';
import { buildRenderableMessageItems, groupProcessIntervals } from '../utils/processGrouping';
import { upsertRealtimeMessages, type NormalizedMessage } from '../../../stores/useSessionStore';
import CollaborationCard from './CollaborationCard';
import WorkerFlow from './WorkerFlow';

afterEach(cleanup);

it('keeps the latest worker state outside the folded trace and opens the original worker from the card', async () => {
  const base = {
    provider: 'pilotdeck',
    timestamp: '2026-01-01T00:00:00Z',
    runId: 'auto',
    sessionId: 's',
  } as const;
  const task = {
    id: 'w',
    role: 'cloud',
    model: 'cloud/M',
    description: 'Prepare a notice',
    state: 'review',
    materials: ['brief.txt'],
    readMaterials: ['brief.txt'],
    files: ['notice.md'],
    sent: true,
    updates: 1,
    received: 1,
  } as const;
  const frame = (revision: number, state: 'review' | 'accepted'): NormalizedMessage => ({
    ...base,
    kind: 'collaboration',
    id: 'frame-' + revision,
    collaboration: {
      coordinator: 'local/L',
      withheld: 0,
      revision,
      task: {
        ...task,
        materials: [...task.materials],
        files: [...task.files],
        readMaterials: [...task.readMaterials],
        state,
      },
    },
  });
  const rows: NormalizedMessage[] = [
    { ...base, id: 'q', kind: 'text', role: 'user', content: 'Task' },
    frame(2, 'review'),
    { ...base, id: 'a', kind: 'text', role: 'assistant', content: 'Done' },
    { ...base, runId: 'manual', id: 'q2', kind: 'text', role: 'user', content: 'Manual model' },
  ];
  const view = normalizedToChatMessages(rows).find((m) => m.collaboration)!.collaboration!;
  const i18n = await createTestI18n();
  const onOpen = vi.fn();
  const card = (data: typeof view) => (
    <I18nextProvider i18n={i18n}>
      <CollaborationCard view={data} onOpen={onOpen} />
    </I18nextProvider>
  );
  const rendered = render(card(view));
  expect(screen.getByText('Awaiting review')).toBeTruthy();
  expect(screen.queryByText('Written to project')).toBeNull();
  expect(screen.getByText('Staged files')).toBeTruthy();
  const combined = upsertRealtimeMessages(rows, [frame(3, 'accepted'), frame(2, 'review')]);
  const messages = normalizedToChatMessages(combined);
  const items = groupProcessIntervals(messages, buildRenderableMessageItems(messages), false).filter(
    (i) => i.message.collaboration,
  );
  expect(items).toHaveLength(1);
  expect(items[0].processRun).toBeUndefined();
  expect(items[0].message.turnId).toBe('auto');
  rendered.rerender(card(items[0].message.collaboration!));
  expect(screen.queryByText('Staged files')).toBeNull();
  expect(screen.getByText('Read')).toBeTruthy();
  expect(screen.getAllByText('Written to project').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'View execution · Prepare a notice' }));
  expect(onOpen).toHaveBeenCalledWith('w');
  const header = within(screen.getByRole('region')).getByRole('button', { expanded: true });
  fireEvent.click(header);
  expect(screen.queryByRole('list')).toBeNull();
});

it('shows cloud proposals separately from merged files and opens each worker by id', async () => {
  const i18n = await createTestI18n();
  const onOpen = vi.fn();
  const common = { model: 'provider/model', state: 'accepted' as const, sent: false, updates: 0, received: 0,
    materials: [], readMaterials: [], files: ['result.txt'] };
  const view = { workflow: true, coordinator: 'local/model', withheld: 0, tasks: [
    { ...common, id: 'cloud', parents: [], phase: 'execute' as const, role: 'cloud' as const, description: 'Create result' },
    { ...common, id: 'merge', parents: ['cloud'], phase: 'integrate' as const, role: 'local' as const, description: 'Verify result' },
  ] };
  const {container} = render(<I18nextProvider i18n={i18n}><WorkerFlow tasks={view.tasks} onOpen={onOpen} /></I18nextProvider>);
  const proposal = screen.getByRole('button',{ name: 'View execution · Cloud · execution · Create result' });
  expect(within(proposal).getByText('Delivered')).toBeTruthy();
  const integration = screen.getByRole('button',{ name: 'View execution · Local · verify and merge · Verify result' });
  expect(within(integration).getByText('Written to project')).toBeTruthy();
  expect(container.querySelectorAll('svg[aria-hidden="true"] > path[fill="none"]')).toHaveLength(2);
  fireEvent.click(proposal);
  fireEvent.click(integration);
  expect(onOpen.mock.calls).toEqual([['cloud'], ['merge']]);
});

it('restores the workflow header and legacy delegation at the user and tool seats even if status arrives last', () => {
  const base = { provider: 'pilotdeck', timestamp: '2026-01-01T00:00:00Z', runId: 'r', sessionId: 's' } as const;
  const task = { id: 'p', phase: 'prepare' as const, role: 'local' as const, description: 'Review',
    model: 'test/m', state: 'accepted' as const, materials: [], readMaterials: [], files: [], sent: true, updates: 0, received: 0 };
  const rows: NormalizedMessage[] = [
    { ...base, id: 'q', kind: 'text', role: 'user', content: 'Question' },
    { ...base, id: 'a', kind: 'text', role: 'assistant', content: 'Checking.' },
    { ...base, id: 'dispatch', kind: 'tool_use', toolId: 'a', toolName: 'agent', toolResult: { content: '{"id":"p"}', isError: false } },
    { ...base, id: 'b', kind: 'text', role: 'assistant', content: 'Report.' },
    { ...base, id: 'header', kind: 'collaboration', collaboration: {workflow: true, withheld: 0, coordinator: 'test', revision: 1} },
    { ...base, id: 'prepare', kind: 'collaboration', collaboration: {workflow: true, withheld: 0, coordinator: 'test', revision: 5, task} },
    { ...base, id: 'execute', kind: 'collaboration', collaboration: {workflow: true, withheld: 0, coordinator: 'test', revision: 6,
      task: {...task, id: 'c', role: 'cloud', phase: 'execute', parents: ['p']}} },
    { ...base, id: 'ordinary', runId: 'manual', kind: 'tool_use', toolName: 'agent', toolId: 'a' },
  ];
  const projected = normalizedToChatMessages(rows);
  expect(projected.map(m => m.id)).toEqual(['q', 'collaboration:r', 'a', 'delegation:r:a', 'b', 'ordinary']);
  expect(projected[3].delegatedWorkers?.map(w => w.id)).toEqual(['p', 'c']);
  expect(projected[5].isSubagentContainer).toBe(true);
});
