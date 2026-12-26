import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { expect, it, vi } from 'vitest';

vi.mock('child_process', async importOriginal => ({
  ...await importOriginal(),
  spawn: (_command, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    queueMicrotask(() => {
      const output = args[0] === 'branch' ? '* \u4e2d\u6587\u5206\u652f\n'
        : args[0] === 'config' ? (args.includes('user.name') ? '\u4e2d\u6587\u7528\u6237\n' : 'user@example.com\n')
          : args.includes('--is-inside-work-tree') ? 'true\n' : '/synthetic/project\n';
      for (const byte of Buffer.from(output)) child.stdout.write(Buffer.from([byte]));
      child.stdout.end();
      child.stderr.end();
      child.emit('close', 0);
    });
    return child;
  },
}));
vi.mock('../projects.js', () => ({ extractProjectDirectory: async () => process.cwd() }));
vi.mock('../pilotdeck-bridge.js', () => ({ runChatViaGateway: vi.fn(), getPilotDeckGateway: vi.fn() }));
vi.mock('../services/remoteGitRoutes.js', () => ({ remoteGitRoutes: (_req, _res, next) => next() }));
import router from './git.js';
import { getSystemGitConfig } from '../utils/gitConfig.js';

it('preserves Chinese Git output when pipe chunks split UTF-8 characters', async () => {
  const route = router.stack.find(layer => layer.route?.path === '/branches').route;
  const json = vi.fn();
  await route.stack[0].handle({ query: { project: 'synthetic' } }, { json });
  expect(json).toHaveBeenCalledWith({
    branches: ['\u4e2d\u6587\u5206\u652f'],
    localBranches: ['\u4e2d\u6587\u5206\u652f'],
    remoteBranches: [],
  });
});

it('preserves Chinese Git user names across pipe chunks', async () => {
  expect(await getSystemGitConfig()).toEqual({
    git_name: '\u4e2d\u6587\u7528\u6237',
    git_email: 'user@example.com',
  });
});
