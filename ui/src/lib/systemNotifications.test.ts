// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { clearWebNotificationBadge, notificationWorkerMessage, showSystemNotification } from './systemNotifications';

afterEach(() => { window.pilotdeckDesktop = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); document.title = 'PilotDeck'; });
it('withdraws deleted task notifications shown before a service worker was available', async () => {
  const closed = vi.fn();
  vi.stubGlobal('Notification', class {
    static permission = 'granted';
    data: NotificationOptions['data'];
    constructor(_title: string, options: NotificationOptions) { this.data = options.data; }
    close() { closed(this.data.scope, this.data.reminderId); }
  });
  const id = 'a'.repeat(64), other = 'b'.repeat(64);
  for (const [scope, reminderId] of [['1', id], ['2', id], ['1', other]]) {
    await showSystemNotification({ id: reminderId, title: 'Task', body: 'Ready', silent: true, persistent: true,
      data: { kind: 'reminder', scope, reminderId, taskId: 'task', sessionId: 'session', eventId: reminderId } });
  }
  await notificationWorkerMessage('notification:task-reconcile', { scope: '1', ids: [other] });
  expect(closed.mock.calls).toEqual([['1', id]]);
  await notificationWorkerMessage('notification:task-dismiss', { scope: '2', id });
  await notificationWorkerMessage('notification:task-reconcile', { scope: '1', ids: [] });
  expect(closed.mock.calls).toEqual([['1', id], ['2', id], ['1', other]]);
});
it('removes legacy web title counts and clears PWA badges without publishing a new count', async () => {
  document.title = '(9) PilotDeck';
  const clear = vi.fn(async () => {});
  const set = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clearAppBadge', { value: clear, configurable: true });
  Object.defineProperty(navigator, 'setAppBadge', { value: set, configurable: true });
  await clearWebNotificationBadge();
  expect(document.title).toBe('PilotDeck');
  expect(clear).toHaveBeenCalledOnce();
  expect(set).not.toHaveBeenCalled();
  delete (navigator as any).clearAppBadge;
  delete (navigator as any).setAppBadge;
  await expect(clearWebNotificationBadge()).resolves.toBeUndefined();
});
it('leaves desktop badge ownership with the main process', async () => {
  window.pilotdeckDesktop = { platform: 'linux' } as NonNullable<Window['pilotdeckDesktop']>;
  const clear = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clearAppBadge', { value: clear, configurable: true });
  await clearWebNotificationBadge();
  expect(clear).not.toHaveBeenCalled();
  delete (navigator as any).clearAppBadge;
});
