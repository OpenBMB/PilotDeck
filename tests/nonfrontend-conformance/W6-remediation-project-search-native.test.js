import { afterAll, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const fixture = await vi.hoisted(async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'project-search-native-'));
  const previousHome = process.env.PILOT_HOME, previousWorkspace = process.env.WORKSPACES_ROOT;
  process.env.PILOT_HOME = join(root, 'home'); process.env.WORKSPACES_ROOT = join(root, 'workspaces');
  return { root, previousHome, previousWorkspace, gateway: null };
});
vi.mock('../../ui/server/pilotdeck-bridge.js', () => ({
  getPilotDeckGateway: async () => fixture.gateway,
  withPilotDeckGatewayReadRetry: operation => operation(fixture.gateway),
  beginProjectDeletion: () => () => {}, beginSessionDeletion: () => () => {},
  isGatewayUnavailableError: () => false,
}));
vi.mock('../../ui/server/database/db.js', () => ({ applyCustomSessionNames() {} }));
import { searchConversations } from '../../ui/server/projects.js';
afterAll(async () => {
  if (fixture.previousHome === undefined) delete process.env.PILOT_HOME; else process.env.PILOT_HOME = fixture.previousHome;
  if (fixture.previousWorkspace === undefined) delete process.env.WORKSPACES_ROOT; else process.env.WORKSPACES_ROOT = fixture.previousWorkspace;
  await rm(fixture.root, { recursive: true, force: true });
});

it('full projects module finds second-page session beyond native catalog preview', async () => {
  const workspace = await mkdtemp(join(fixture.root, 'workspace-'));
  const marker = join(process.env.PILOT_HOME, 'projects', 'selected');
  await mkdir(marker, { recursive: true }); await writeFile(join(marker, '.cwd'), workspace);
  const calls = [], frames = [];
  fixture.gateway = {
    listProjects: async () => ({ projects: [{ projectKey: workspace, fullPath: workspace, sessionCount: 6 }] }),
    describeProject: async () => ({ sessionCount: 0 }),
    async listSessions(input) {
      calls.push(input);
      if (input.projectKey === process.env.PILOT_HOME) return { sessions: [] };
      if (input.cursor === 'tail') return { sessions: [{ sessionId: 'sixth', summary: 'needle final', lastModified: 1 }] };
      return { sessions: Array.from({ length: 5 }, (_, index) => ({ sessionId: `first-${index}`, summary: 'other', lastModified: 1 })), nextCursor: 'tail' };
    },
  };
  expect(await searchConversations('needle', 50, frame => frames.push(frame))).toEqual({ totalMatches: 1 });
  expect(frames[0].projectResult.matches.map(row => row.id)).toEqual(['sixth']);
  expect(calls.some(input => input.projectKey === workspace && input.cursor === 'tail')).toBe(true);
});
