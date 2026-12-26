// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticatedFetch } from './api';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('authenticated fetch', () => {
  it('ignores legacy attribution responses without creating or sending a device ID', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('{}', {
      headers: { 'x-pilotdeck-user-id': 'a'.repeat(32), 'x-pilotdeck-request-headers-mode': 'full' },
    }));
    vi.stubGlobal('fetch', fetch);
    await authenticatedFetch('/api/auth/user');
    expect(localStorage.getItem('pilotdeck-device-id')).toBeNull();
    localStorage.setItem('pilotdeck-device-id', 'old-id');
    await authenticatedFetch('/api/projects');
    for (const [, init] of fetch.mock.calls) {
      expect([...new Headers(init?.headers).keys()].filter(key => key.startsWith('x-pilotdeck-'))).toEqual([]);
    }
  });
  it('merges Headers and tuple options without changing auth or multipart boundaries', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await authenticatedFetch('/api/test', { headers: new Headers({ Authorization: 'Bearer explicit', 'X-Custom': 'yes' }), body: new FormData() });
    const headers = new Headers(fetch.mock.calls[0][1]?.headers);
    expect(headers.get('authorization')).toBe('Bearer explicit');
    expect(headers.get('x-custom')).toBe('yes');
    expect(headers.has('x-pilotdeck-request-id')).toBe(false);
    expect(headers.has('content-type')).toBe(false);
  });
  it('ignores a previous login response that arrives after switching users', async () => {
    let finish!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
    localStorage.setItem('auth-token', 'old-user');
    const pending = authenticatedFetch('/api/projects');
    localStorage.setItem('auth-token', 'new-user');
    finish(new Response('{}', { headers: { 'x-pilotdeck-user-id': 'c'.repeat(32), 'X-Refreshed-Token': 'old-user-refreshed' } }));
    await pending;
    expect(localStorage.getItem('auth-token')).toBe('new-user');
  });
});
