import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/completion-gate-audit-corrected");
assert(!existsSync(output), "Preserve the original completion audit");
await mkdir(output);
const read = path => readFile(resolve(root, path), "utf8");
const json = async path => JSON.parse(await read(path));
const artifact = path => json(`docs/architecture/runtime-review-20261016/D/artifacts/${path}`);
const execute = async (name, command, args, timeoutMs = 30000) => {
  const env = {...process.env};
  delete env.NODE_OPTIONS;
  const child = spawn(command, args, {cwd: root, env, stdio: ["ignore", "pipe", "pipe"]});
  const exit = new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolveExit({code, signal}));
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", data => {stdout += data;});
  child.stderr.on("data", data => {stderr += data;});
  const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
  const status = await exit.finally(() => clearTimeout(timer));
  await writeFile(resolve(output, `${name}.stdout.log`), stdout);
  await writeFile(resolve(output, `${name}.stderr.log`), stderr);
  return {pid: child.pid, ...status, stdout, stderr};
};
const head = await execute("head", "git", ["rev-parse", "HEAD"]);
assert.equal(head.code, 0);
assert.equal(head.stdout.trim(), "44440c9fd23eacc73d0826e662f746bd28da5aa1");
const branch = await execute("branch", "git", ["branch", "--show-current"]);
assert.equal(branch.code, 0);
assert.equal(branch.stdout.trim(), "standalone_alpha1_clean_1009");

const remote = await execute("remote-retained-acceptance", "ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "jinan40", "cat /tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json"]);
assert.equal(remote.code, 0, remote.stderr);
const remoteEnvironment = await execute("remote-environment", "ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "jinan40", "cat /tmp/pilotdeck-d-current-20261018-full-artifacts/environment.json"]);
assert.equal(remoteEnvironment.code, 0, remoteEnvironment.stderr);
const linux = {environment: JSON.parse(remoteEnvironment.stdout), summary: JSON.parse(remote.stdout)};
assert.equal(linux.environment.commit, head.stdout.trim());
assert.equal(linux.environment.platform, "linux");
assert(linux.environment.rootfs && linux.environment.delegatedRoot);
assert.equal(linux.summary.overall, "FAIL");
assert.equal(linux.summary.mandatoryCaseCount, 68);
assert.equal(linux.summary.counts.FAIL, 2);
assert.equal(linux.summary.counts.NOT_RUN, 3);

const failures = await execute("original-eight", process.execPath, ["--import", "tsx", "--test", "tests/agent/modules/D-sidecar-unknown-failures.spec.ts"]);
const testCounts = Object.fromEntries([...failures.stdout.matchAll(/^# (tests|pass|fail|cancelled|skipped) (\d+)$/gm)].map(match => [match[1], Number(match[2])]));
assert.equal(failures.code, 1);
assert.deepEqual(testCounts, {tests: 8, pass: 0, fail: 8, cancelled: 0, skipped: 0});
assert.equal((failures.stdout.match(/Missing expected rejection\./g) ?? []).length, 8);

const sdkPackage = await json("packages/sdk/package.json");
const sdkBuild = await artifact("sdk-isolated-node22/result.json");
const sdkSource = {entities: existsSync(resolve(root, "packages/sdk/src/entities.ts")),
  executionEntities: existsSync(resolve(root, "packages/sdk/src/execution-entities.ts")),
  packageExports: Object.keys(sdkPackage.exports), indexHasEntities: /entities/.test(await read("packages/sdk/src/index.ts"))};
assert.equal(sdkSource.entities, false);
assert.equal(sdkSource.executionEntities, false);
assert.equal(sdkSource.indexHasEntities, false);
assert.equal(sdkBuild.compiler.code, 0);
const hostSource = await read("src/sandbox/SessionExecutionProviderHost.ts");
const host = await artifact("host-drain-process/result.json");
const hostDispose = hostSource.slice(hostSource.indexOf("  dispose(): Promise<void>"), hostSource.indexOf("  private assertActive"));
assert(hostDispose.includes("provider.dispose()"));
assert(!hostDispose.includes("handle.dispose()"));
assert(host.events.findIndex(event => event.kind === "effect") > host.events.findIndex(event => event.kind === "host-dispose-returned"));
const joined = await artifact("stdio-builtin-write-five-modes/fact-model-join-query.json");
assert.equal(joined.verified.length, 5);
assert(joined.verified.every(row => row.rawFactRuntimeCommits.every(receipt => receipt === null)));
const crash = await artifact("cross-session-permission-crash-delayed/fresh-process-query.json");
const recovery = await artifact("pending-crash-same-root-recovery/fresh-process-detail.json");
const a = recovery.reports.find(report => report.id === "A");
assert.equal(a.oldRecovery, "result_unknown");
assert.equal(a.synthetic.differsFromOriginalSuccessFact, true);
const unknown = await artifact("direct-builtin-unknown-ledger-query/fresh-process-query.json");
const deploymentSource = await read("src/agent/modules/transport/AgentLoopDeploymentProfile.ts");
assert(deploymentSource.includes('if (normalized === "native") throw new Error('));
const gates = [
  {id: "Linux/nsjail/rootfs/delegated-cgroup", status: "contradicted-and-incomplete",
    evidence: linux.summary, boundary: "Retained remote run, not a newly executed acceptance or live service",
    required: "Resolve actual lifecycle failures and execute MODEL-A/B/RESUME under attributed Linux provider configuration",
    authorizedProgress: "Read retained remote artifacts; remote execution/writes are outside current D-only write scope"},
  {id: "SDK-entities-source-export-clean-build-query", status: "contradicted", evidence: {currentSource: sdkSource,
    retainedCleanBuild: {node: sdkBuild.node, compilerExit: sdkBuild.compiler.code, queryType: sdkBuild.queryType, entityExports: sdkBuild.entityExports}},
    required: "Entities implementation and public exports, followed by valid clean build/entities query",
    authorizedProgress: "Read/query evidence; implementing the missing API requires production changes outside D"},
  {id: "SEP-08-Host-active-handle-drain", status: "contradicted", evidence: {providerDisposeOnlyInCurrentHost: true,
    events: host.events, effectAfterHostDispose: host.effectAfterHostDispose},
    required: "Establish and implement drain ownership for shutdown/replacement/pending/late handles, verify actual providers",
    authorizedProgress: "Retain generic Host counterexample; production Host/provider fixes and Linux execution outside current scope"},
  {id: "X06-single-final-authorization", status: "partial-open", evidence: {
    fiveModes: joined.verified.map(row => ({mode: row.mode, decisions: row.permissionDecideCount, final: row.finalDecision, effects: row.effects})),
    crashLateAllowDelivered: crash.crash.lateAnswer.delivered, nativeLoopRejectedByDeployment: true},
    required: "Resolve applicable lifecycle/cancellation and provider/native deployment contract gaps; preserve independent decision/effect identities",
    authorizedProgress: "D-only evidence can further diagnose boundary; cannot change implementation to close confirmed failures"},
  {id: "X07-fact-observation-M16-M04-model-chain", status: "contradicted-and-incomplete", evidence: {
    rawFactRuntimeCommits: joined.verified.map(row => row.rawFactRuntimeCommits),
    trace: joined.verified.map(row => row.trace), actualRecovery: a},
    required: "One authoritative queryable tool fact/observation/result/receipt identity with agreement after cancellation and recovery",
    authorizedProgress: "Preserve observed success fact versus placeholder versus synthetic error; no D-only receipt query supplies missing production correlation"},
  {id: "X12-disconnect-restart-replay", status: "partial-with-counterexamples", evidence: {
    delayedCrash: crash.reports, sameRootRecovery: recovery.reports, directUnknownLedgerQuery: unknown},
    required: "Typed unknown propagation and intended full-history old-operation reconciliation with actual effects/late results, applicable Linux/model evidence",
    authorizedProgress: "Current probes prove real process interruption/refusal/new-turn behavior, not resolution of the old operation"},
  {id: "original-eight-Missing-expected-rejection", status: "contradicted", evidence: {testCounts, exitCode: failures.code,
    log: "original-eight.stdout.log", usesOriginalAssertions: true},
    required: "Resolve distinct recovery/send/acceptance/reconciliation/persistence contract failures without weakening original assertions",
    authorizedProgress: "Original assertions remain unchanged; runtime/test/protocol remediation outside D is not authorized"},
];
const report = {pid: process.pid, node: process.version, checkedAt: new Date().toISOString(), branch: branch.stdout.trim(), head: head.stdout.trim(),
  overall: "not-complete", goalStatus: "active", gates, evidenceScope: "Current source reads, new original-eight rerun, read-only remote retained acceptance and retained local actual process artifacts",
  decision: "Do not mark complete. Preserve findings. Further D-only diagnosis cannot substitute for required production fixes and outstanding Linux/model acceptance.",
  processes: [head.pid, branch.pid, remote.pid, remoteEnvironment.pid, failures.pid]};
await writeFile(resolve(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({pid: process.pid, branch: report.branch, head: report.head, overall: report.overall,
  gates: gates.map(gate => ({id: gate.id, status: gate.status})), originalEight: testCounts, remote: linux.summary.counts}, null, 2));
