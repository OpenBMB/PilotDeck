import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('cloneGitHubRepository', () => {
  it('terminates the Git process when its caller aborts', async () => {
    const child = createChildProcess();
    const cloneGitHubRepository = await loadCloneHelper(child);
    const controller = new AbortController();
    const pending = cloneGitHubRepository('https://github.com/openbmb/PilotDeck.git', '/tmp/PilotDeck', null, {
      signal: controller.signal,
      timeoutMs: 60_000,
    });
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError', code: 'ABORT_ERR' });

    controller.abort();

    await rejected;
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('terminates the Git process after the clone timeout', async () => {
    vi.useFakeTimers();
    const child = createChildProcess();
    const cloneGitHubRepository = await loadCloneHelper(child);
    const pending = cloneGitHubRepository('https://github.com/openbmb/PilotDeck.git', '/tmp/PilotDeck', null, { timeoutMs: 100 });
    const rejected = expect(pending).rejects.toMatchObject({ code: 'GIT_CLONE_TIMEOUT' });

    await vi.advanceTimersByTimeAsync(100);

    await rejected;
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });
});

function createChildProcess() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = vi.fn((signal) => {
    queueMicrotask(() => child.emit('close', null, signal));
    return true;
  });
  return child;
}

async function loadCloneHelper(child) {
  vi.doMock('child_process', async (importOriginal) => {
    const actual = await importOriginal();
    const spawn = vi.fn(() => child);
    return { ...actual, spawn, default: { ...(actual.default || actual), spawn } };
  });
  vi.doMock('../projects.js', () => ({ addProjectManually: vi.fn(), extractProjectDirectory: vi.fn() }));
  vi.doMock('../discovery-plans.js', () => ({
    getProjectDiscoveryContext: vi.fn(),
    getProjectDiscoveryPlansOverview: vi.fn(),
    getProjectDiscoveryPlanReport: vi.fn(),
    rerunDiscoveryPlan: vi.fn(),
    getProjectWorkCycles: vi.fn(),
    applyWorkCycle: vi.fn(),
    archiveWorkCycle: vi.fn(),
  }));
  return (await import('./projects.js')).cloneGitHubRepository;
}

describe('GET /clone-progress security validation', () => {
  it.each([
    ['--upload-pack=id', 'Invalid Git repository URL'],
    ['-c protocol.ext.allow=always', 'Invalid Git repository URL'],
    ['file:///tmp/repo', 'Git URL must use HTTP(S) or SSH'],
    ['ext::sh -c id', 'Git URL must use HTTP(S) or SSH'],
    ['https://github.com/org/..', 'Invalid repository name'],
    ['https://github.com/org/.', 'Invalid repository name'],
  ])('rejects unsafe githubUrl %s before spawning git', async (githubUrl, expectedMessage) => {
    const os = await import('node:os');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const express = (await import('express')).default;
    const spawnMock = vi.fn(() => createChildProcess());

    vi.doMock('child_process', async (importOriginal) => {
      const actual = await importOriginal();
      return { ...actual, spawn: spawnMock, default: { ...(actual.default || actual), spawn: spawnMock } };
    });
    vi.doMock('../projects.js', () => ({ addProjectManually: vi.fn(), extractProjectDirectory: vi.fn() }));
    vi.doMock('../discovery-plans.js', () => ({
      getProjectDiscoveryContext: vi.fn(),
      getProjectDiscoveryPlansOverview: vi.fn(),
      getProjectDiscoveryPlanReport: vi.fn(),
      rerunDiscoveryPlan: vi.fn(),
      getProjectWorkCycles: vi.fn(),
      applyWorkCycle: vi.fn(),
      archiveWorkCycle: vi.fn(),
    }));
    vi.doMock('../database/db.js', () => ({
      githubTokensDb: { getTokenById: vi.fn() },
    }));

    const router = (await import('./projects.js')).default;
    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'pilotdeck-clone-sec-'));
    const app = express();
    app.use('/api/projects', router);
    const server = await new Promise((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    try {
      const port = server.address().port;
      const resp = await fetch(
        `http://127.0.0.1:${port}/api/projects/clone-progress?path=${encodeURIComponent(workspace)}&githubUrl=${encodeURIComponent(githubUrl)}`,
      );
      const body = await resp.text();
      expect(body).toContain(expectedMessage);
      expect(spawnMock).not.toHaveBeenCalled();
    } finally {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(workspace, { recursive: true, force: true });
    }
  });

  it('spawns git clone with -- separator and protocol.ext.allow=never for valid URLs', async () => {
    const os = await import('node:os');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const express = (await import('express')).default;
    const child = createChildProcess();
    const spawnMock = vi.fn(() => {
      queueMicrotask(() => child.emit('close', 0));
      return child;
    });

    vi.doMock('child_process', async (importOriginal) => {
      const actual = await importOriginal();
      return { ...actual, spawn: spawnMock, default: { ...(actual.default || actual), spawn: spawnMock } };
    });
    vi.doMock('../projects.js', () => ({
      addProjectManually: vi.fn(async (p) => ({ path: p })),
      extractProjectDirectory: vi.fn(),
    }));
    vi.doMock('../discovery-plans.js', () => ({
      getProjectDiscoveryContext: vi.fn(),
      getProjectDiscoveryPlansOverview: vi.fn(),
      getProjectDiscoveryPlanReport: vi.fn(),
      rerunDiscoveryPlan: vi.fn(),
      getProjectWorkCycles: vi.fn(),
      applyWorkCycle: vi.fn(),
      archiveWorkCycle: vi.fn(),
    }));
    vi.doMock('../database/db.js', () => ({
      githubTokensDb: { getTokenById: vi.fn() },
    }));

    const router = (await import('./projects.js')).default;
    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'pilotdeck-clone-ok-'));
    const app = express();
    app.use('/api/projects', router);
    const server = await new Promise((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    try {
      const port = server.address().port;
      const targetUrl = 'https://github.com/openbmb/PilotDeck.git';
      const resp = await fetch(
        `http://127.0.0.1:${port}/api/projects/clone-progress?path=${encodeURIComponent(workspace)}&githubUrl=${encodeURIComponent(targetUrl)}`,
      );
      const body = await resp.text();
      expect(body).toContain('Repository cloned successfully');
      expect(spawnMock).toHaveBeenCalledWith(
        'git',
        [
          'clone',
          '-c',
          'protocol.ext.allow=never',
          '--progress',
          '--',
          targetUrl,
          path.join(fs.realpathSync(workspace), 'PilotDeck'),
        ],
        expect.any(Object),
      );
    } finally {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(workspace, { recursive: true, force: true });
    }
  });
});

