import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3/PilotDeck/node_modules/typescript/lib/typescript.js';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const reviewed = '64ae532785b701c929b19bb209ca66e2f27bce8f', current = '9cd605e6f7f4f207bbd00ecb29a4b0230d3be8e9';
const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const file = 'src/extension/plugins/runtime/PluginRuntime.ts';
const source = commit => git(['show', `${commit}:${file}`]);
function methods(text) {
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'PluginRuntime'); assert.ok(cls);
  return new Map(cls.members.filter(node => node.name).map(node => [node.name.getText(ast), node.getText(ast)]));
}
const prior = methods(source(reviewed)), next = methods(source(current));
const controls = ['cleanupRebuiltPlugin', 'dispose', 'lifecycleState'].map(method => {
  const equal = prior.get(method) === next.get(method); assert.ok(equal, method); return { method, equal };
});
const shared = ['src/extension/plugins/runtime/PluginRegistry.ts', 'src/extension/plugins/protocol/plugin.ts'].map(path => {
  const equal = git(['show', `${reviewed}:${path}`]) === git(['show', `${current}:${path}`]); assert.ok(equal); return { path, equal };
});
const base = `${art}/W4/remediation/R75-cleanup-process-0131`;
const receipt = read(`${base}/receipt.json`);
const runs = receipt.runs.map(row => {
  const text = fs.readFileSync(`${base}/${row.scope}/test.log`, 'utf8');
  const counts = Object.fromEntries(['pass', 'fail', 'cancelled', 'skipped'].map(key => [key, Number(text.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
  for (const [key, value] of Object.entries(counts)) assert.equal(value, row.counts[key]);
  assert.equal(row.exit_code, 0); return { scope: row.scope, exit: row.exit_code, counts, log: `${base}/${row.scope}/test.log` };
});
const original = read(`${base}/cleanup-original/output/cleanup-retention.json`);
assert.equal(original.lifecycleState, 'draining'); assert.ok(original.disposalError); assert.equal(original.allocated, 2);
const report = {
  status: 'SUPERSEDED_BY_R75_BOUNDED_REPAIR_NOT_CURRENT_OPEN_P1',
  historicalFinding: 'W7-W8-C5-58-ALLOCATED-CLEANUP-LOST', repairFinding: 'W8-C5-CLEANUP-RETENTION-57',
  independentlyReviewedSource: reviewed, exactCurrentCandidate: current, independentReceipt: `${base}/receipt.json`,
  rawLogsCrosschecked: runs, originalRepairedObservation: original, unchangedCriticalMethods: controls, unchangedRegistryProtocol: shared,
  currentWorkspaceRuntimeEqualsExactCandidate: fs.readFileSync(`${repo}/${file}`, 'utf8') === source(current),
  productionDelta: git(['diff', reviewed, current, '--', file]),
  interpretation: 'R75 independently closes original cleanup-retention failure at its frozen scope; current candidate retains identical cleanup promise, disposal join and draining getter. Later Runtime changes enroll contribution owner admission and gate access/publication. Do not list original failure as currently uncorrected; original red is retained.',
  limits: 'Whole PluginRuntime file is not equal R75. No new current full dependency closure, W8 Web9 integration or external resource acceptance follows from method equality. No historical product test rerun or repair.',
  testsExecutedThisAudit: 0, goalMutated: false, crossChatMessages: 0, parentAcceptance: 0, wholeClausePass: false,
};
const target = `${repo}/docs/plan/nonfrontend-conformance/W5/remediation/reviews/c5-r75-supersession-20261026.json`;
fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ status: report.status, methods: controls.length, logs: runs.length, totalHistoricalPass: runs.reduce((n, row) => n + row.counts.pass, 0) }));
