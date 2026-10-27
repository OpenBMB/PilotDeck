import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function fixture() {
  const sends = []; const removed = []; const disabled = new Set(); let now = 0;
  const source = readFileSync('ui/server/services/notification-orchestrator.js', 'utf8').replace(/^import .*?;\n/gms, '').replace(/export\s*\{[\s\S]*?\};?\s*$/, '');
  const api = runInNewContext(`${source}\n;({createNotificationEvent, notifyUserIfEnabled, notifyRunStopped, notifyRunFailed})`, {
    webPush: { sendNotification(subscription, payload) { sends.push({ subscription, payload: JSON.parse(payload) }); return Promise.resolve(); } },
    notificationPreferencesDb: { getPreferences(userId) { return { channels: { webPush: !disabled.has(userId) }, events: { stop: true, error: true, actionRequired: true } }; } },
    pushSubscriptionsDb: { getSubscriptions(userId) { return [{ endpoint: `local:${userId}`, keys_p256dh: 'fixture', keys_auth: 'fixture' }]; }, removeSubscription(value) { removed.push(value); } },
    sessionNamesDb: { getName() { return 'Original session'; } },
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } },
    logUiServerCatch() {}, console: { error() {} },
  });
  return { api, sends, removed, disabled, advance(ms) { now += ms; } };
}

for (const mode of ['explicit', 'fallback', 'stopped', 'failed']) test(`Notification ${mode} dedupe is scoped to original recipient`, () => {
  const f = fixture(); const event = f.api.createNotificationEvent({ provider: 'pilotdeck', sessionId: 'session', kind: 'error', code: 'run.failed', ...(mode === 'explicit' ? { dedupeKey: 'same-event' } : {}) });
  for (const userId of ['first', 'second', 'first', 'second']) {
    if (mode === 'stopped') f.api.notifyRunStopped({ userId, provider: 'pilotdeck', sessionId: 'session' });
    else if (mode === 'failed') f.api.notifyRunFailed({ userId, provider: 'pilotdeck', sessionId: 'session', error: 'original failure' });
    else f.api.notifyUserIfEnabled({ userId, event });
  }
  assert.deepEqual(f.sends.map(send => send.subscription.endpoint), ['local:first', 'local:second']);
});

test('Notification recipient/event tuple cannot collide at delimiters', () => {
  const f = fixture();
  f.api.notifyUserIfEnabled({ userId: 'user:event', event: { provider: 'pilotdeck', dedupeKey: 'key' } });
  f.api.notifyUserIfEnabled({ userId: 'user', event: { provider: 'pilotdeck', dedupeKey: 'event:key' } });
  assert.equal(f.sends.length, 2);
});

test('Notification original same-recipient suppression, expiry, preference gate and payload remain', () => {
  const f = fixture(); const event = f.api.createNotificationEvent({ provider: 'pilotdeck', sessionId: 'session', kind: 'error', code: 'run.failed', meta: { error: 'original failure' }, dedupeKey: 'event' });
  f.disabled.add('first'); f.api.notifyUserIfEnabled({ userId: 'first', event }); assert.equal(f.sends.length, 0);
  f.disabled.delete('first'); f.api.notifyUserIfEnabled({ userId: 'first', event }); f.api.notifyUserIfEnabled({ userId: 'first', event }); assert.equal(f.sends.length, 1);
  assert.equal(f.sends[0].payload.title, 'Original session'); assert.equal(f.sends[0].payload.body, 'PilotDeck: Run Failed: original failure');
  assert.equal(f.sends[0].payload.data.sessionId, 'session'); f.advance(20001); f.api.notifyUserIfEnabled({ userId: 'first', event }); assert.equal(f.sends.length, 2);
});
