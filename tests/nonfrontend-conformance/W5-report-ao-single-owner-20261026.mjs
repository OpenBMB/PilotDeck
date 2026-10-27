import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/remediation';
const docs = `${repo}/docs/plan/nonfrontend-conformance/W5/remediation`;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const e = read(`${art}/w5-ao-single-owner-20261026-e/receipt.json`);
const g = read(`${art}/w5-ao-single-owner-20261026-g/receipt.json`);
assert.equal(e.allExpectedOutcomes, true); assert.equal(g.allExpectedOutcomes, true);
assert.equal(e.results.reduce((n, row) => n + row.counts.pass, 0), 18);
assert.equal(g.results.reduce((n, row) => n + row.counts.pass, 0), 1);
const files = ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/createApplyHandler.ts'];
const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
const correspondence = files.map(path => {
  const original = git(['show', `${e.captures.successor.commit}:${path}`]);
  assert.equal(original, git(['show', `${g.captures.successor.commit}:${path}`]));
  assert.equal(original, fs.readFileSync(`${repo}/${path}`, 'utf8'));
  return { path, rootsEqualEAndGAndWorkspace: true };
});
const types = name => JSON.parse(fs.readFileSync(`${art}/w5-ao-single-owner-20261026-${name}/successor-types/stdout.log`, 'utf8').trim());
const record = {
  request_id: 'W5-CROSS-MODULE-AUTHORITY-RECONCILIATION-20261026',
  status: 'C5_SUPERSEDED_R75_AO_OWNER_REPAIR_AUTHOR_VERIFIED_PENDING_INDEPENDENT',
  base_commit: '9cd605e6f7f4f207bbd00ecb29a4b0230d3be8e9',
  candidate_commit: g.captures.successor.commit, archive_id: g.captures.successor.id,
  selected_production: correspondence,
  C5: { disposition: 'SUPERSEDED_BY_R75_BOUNDED_REPAIR_NOT_CURRENT_OPEN_P1',
    evidence: 'reviews/c5-r75-supersession-20261026.json',
    limitation: 'Original repaired callback cleanup scope only; not current full Web integration acceptance; no historical rerun or repair.' },
  AO: { disposition: 'DUPLICATE_POLICY_AND_LIFECYCLE_CONFIRMED_REPAIRED_PENDING_INDEPENDENT',
    before: 'Standalone reimplemented project storage retention, cycle/workspace/plan policy, Fire creation and pending/stop alongside enabled Runtime. Different scope alone did not justify two implementations.',
    after: 'createApplyHandler is an adapter to apply-only AlwaysOnManager; original manager owns lazy normalized project runtime selection and stop, original Runtime owns policy/active-control drain/storage retention, DiscoveryFire remains sole physical apply/lock/effect owner. W6 unchanged.',
    behavior: 'Original workspace rejection, cached stop identity, held/failure retention, alias/repeated project identity, original refusal/no replay and actual SDK/WebSocket/Gateway/AgentLoop/write_file verified.',
    stopped_error_mapping: 'Standalone adapter preserves prior rejecting API by mapping original manager not_ready; enabled Port retains structured not_ready.',
    scope: 'Apply-only never starts discovery scheduler; rerun/abort fallback unsupported results retained.' },
  first_red: `${art}/w5-ao-single-owner-20261026-b/receipt.json`,
  first_red_detail: 'Original source 2 pass/3 fail. No delegated Runtime policy, enabled missing-workspace divergence and cached stop identity failure. C repeats same original outcomes with fixture finally robust.',
  author_evidence: [
    { receipt: `${art}/w5-ao-single-owner-20261026-e/receipt.json`, pass: 18, fail: 0, types: types('e'), inputs: 1725 },
    { receipt: `${art}/w5-ao-single-owner-20261026-g/receipt.json`, pass: 1, fail: 0, types: types('g'), inputs: g.verified.successorAfter.verifiedFiles },
  ],
  retained_failures: 'A missing frozen regression inputs; B missing exact facade metadata; C external record rewrite; F ENAMETOOLONG from test artifact path. Preserved and not relabeled as passing. G short fixture path fixes F environment setup without production change.',
  next: 'Independent original-owner review of exact three-production-file overlay and new refusal/lifecycle controls; W6 consumes exact successor only after independent review and integrates full candidate. Broader 35/8 and profiles stay scoped.',
  independent_acceptance: false, full_graph_accepted: false, whole_clause_pass: false, parent_acceptance: 0,
  global_counts: '67/1096 unchanged', cron_multiwriter_cross_process_expectedRevision_required: true,
  windows: 'USER_EXCLUDED_NOT_TESTED', cross_chat_message_sent: false, goal_mutated: false,
};
fs.writeFileSync(`${docs}/ao-single-owner-local-handoff-20261026.json`, JSON.stringify(record, null, 2) + '\n');
const log = `${docs}/coordination-requests.jsonl`;
if (!fs.readFileSync(log, 'utf8').includes(record.request_id)) fs.appendFileSync(log, JSON.stringify(record) + '\n');
console.log(JSON.stringify({ candidate: record.candidate_commit, archive: record.archive_id, pass: 19, types: record.author_evidence.map(x => x.types), productionCorrespondence: correspondence }));
