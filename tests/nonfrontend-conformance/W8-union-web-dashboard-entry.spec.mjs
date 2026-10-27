import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createProjectId, sanitizeSessionIdForPath } from '../../ui/server/utils/pilotPaths.js';

const root = process.env.W8_UNION_ENTRY_ARTIFACT;
assert.ok(root && process.env.HOME.startsWith(root) && process.env.PILOT_HOME.startsWith(root));
test('full original bridge dashboard entry refreshes transcript projections without rewriting source', { timeout: 15000 }, async () => {
  const project = path.join(root, 'project'), sid = 'web:s_union_projection', turnId = 'original-turn';
  const chats = path.join(process.env.PILOT_HOME, 'projects', createProjectId(project), 'chats');
  fs.mkdirSync(chats, { recursive: true });
  fs.writeFileSync(path.join(path.dirname(chats), '.cwd'), project);
  const transcript = path.join(chats, `${sanitizeSessionIdForPath(sid)}.jsonl`);
  const content = label => [
    { type: 'accepted_input', turnId, messages: [{ content: [{ type: 'text', text: `query-${label}` }] }] },
    { type: 'assistant_message', turnId, message: { content: [{ type: 'tool_call', name: `tool-${label}` }] } },
    { type: 'subagent_started', turnId, promptPreview: `prompt-${label}` },
  ].map(JSON.stringify).join('\n') + '\n';
  fs.writeFileSync(transcript, content('old'));
  const fixed = new Date('2026-10-01T00:00:00Z'); fs.utimesSync(transcript, fixed, fixed);
  const statsDir = path.join(process.env.PILOT_HOME, 'router'); fs.mkdirSync(statsDir, { recursive: true });
  const stats = path.join(statsDir, 'stats.jsonl');
  fs.writeFileSync(stats, ['main', 'main', 'subagent'].map((role, index) => JSON.stringify({
    sessionId: sid, projectPath: project, turnId, role, provider: 'fixture', model: 'no-call',
    startedAt: `2026-10-01T00:00:0${index}.000Z`, endedAt: `2026-10-01T00:00:0${index}.100Z`,
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, cost: { total: 0 },
  })).join('\n') + '\n');
  const originalStats = fs.readFileSync(stats);
  const bridge = await import('../../ui/server/pilotdeck-bridge.js');
  const snapshots = [];
  const read = label => {
    const data = bridge.getRouterDashboardData();
    const selected = data.projects.find(entry => entry.fullPath === project);
    assert.ok(selected); assert.equal(selected.sessions.length, 1);
    const session = selected.sessions[0];
    assert.equal(session.sessionId, sid);
    assert.deepEqual(session.userQueries, [`query-${label}`]);
    assert.deepEqual(session.routing.requestLog.map(entry => entry.query), [`query-${label}`, `→ tool-${label}`, `prompt-${label}`]);
    assert.ok(session.routing.requestLog.every(entry => entry.turnId === turnId));
    snapshots.push(session);
  };
  read('old');
  const replacement = `${transcript}.replacement`; fs.writeFileSync(replacement, content('new'));
  fs.utimesSync(replacement, fixed, fixed); fs.renameSync(replacement, transcript);
  const beforeRead = fs.readFileSync(transcript);
  read('new');
  assert.deepEqual(fs.readFileSync(transcript), beforeRead);
  assert.deepEqual(fs.readFileSync(stats), originalStats);
  fs.writeFileSync(path.join(root, 'dashboard-entry-receipt.json'), JSON.stringify({ snapshots,
    fullOriginalBridgeImport: true, originalExportedDashboardEntry: true, actualFilesystem: true,
    seededStatsNotProductionProducer: true, titleProcessLifetimePolicyUnchanged: true,
    sourceWritesByQuery: 0, sessionsCreated: 0, modelRequests: 0, wholeFacetPass: false }, null, 2));
});
