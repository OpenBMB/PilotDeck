import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { createProjectSessionDataPlane } from "../../src/session/storage/ProjectSessionDataPlane.js";
import { nodeProjectSessionReplacementPort } from "../../src/session/replacement/NodeProjectSessionReplacementPort.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";

const [mode, root] = process.argv.slice(2);
const plans = [
  { projectRoot: join(root, "project-one"), sessionId: "first", transactionId: "11111111-1111-4111-8111-111111111111", action: "commit" },
  { projectRoot: join(root, "project-two"), sessionId: "second", transactionId: "22222222-2222-4222-8222-222222222222", action: "rollback" },
];

async function run() {
  if (mode.startsWith("prepare")) {
    const saved = [];
    for (const plan of plans) {
      const options = { ...plan, pilotHome: root };
      const storage = createAgentProjectSessionStorage(options);
      await storage.transcript.recordSessionMetadata(plan.sessionId, "original", { title: "original " + plan.sessionId });
      const originalEntries = (await storage.events.read()).entries;
      const original = await readFile(storage.transcriptPath, "utf8");
      await storage.dispose();
      await nodeProjectSessionReplacementPort.prepare({ ...options, preparedAt: new Date().toISOString(),
        replacementTurnId: "new-turn", originalEntries, replacementEntries: [] });
      if (plan.action === "commit") {
        const replacement = createAgentProjectSessionStorage(options);
        try {
          await replacement.restore();
          await replacement.transcript.recordAcceptedInput(plan.sessionId, "new-turn", [{ role: "user", content: [{ type: "text", text: "committed replacement" }] }]);
        } finally { await replacement.dispose(); }
      }
      const base = join(getPilotProjectChatDir(plan.projectRoot, root), `.${plan.sessionId}.${plan.transactionId}`);
      if (mode === "prepare-legacy" || mode === "prepare-broken") {
        const journal = JSON.parse(await readFile(base + ".replace.json", "utf8"));
        delete journal.projectRoot;
        await writeFile(base + ".replace.json", mode === "prepare-broken" ? "{broken" : JSON.stringify(journal));
      }
      if (mode === "prepare-failure" && plan.action === "rollback") await writeFile(base + ".replace.bak", "{broken");
      saved.push({ ...plan, path: storage.transcriptPath, original });
    }
    return { saved };
  }
  const diagnostics: RuntimeRecord[] = [];
  const live = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ projectId: plans[0].projectRoot }, {
    emit(record) { diagnostics.push(record); live.emit(record); },
  });
  const plane = createProjectSessionDataPlane({ observation });
  const result = mode === "cold-query" ? undefined : plane.replacement.recover({ pilotHome: root });
  const query = createEntityQuery({ authorize: async request => {
    const plan = plans.find(item => item.projectRoot === request.projectId && item.sessionId === request.sessionId);
    if (!plan) throw new Error("scope forbidden");
    return { projectId: plan.projectRoot, sessionId: plan.sessionId };
  }, resolve: async scope => [live.source(scope)] });
  const pages = [];
  for (const plan of plans) pages.push(await query({ projectId: plan.projectRoot, sessionId: plan.sessionId,
    entityType: "session.replacement", entityId: plan.transactionId, operationId: plan.transactionId }));
  const count = diagnostics.filter(record => "entityChange" in record.data).length;
  const repeated = mode === "cold-query" ? undefined : plane.replacement.recover({ pilotHome: root });
  return { result, pages, repeated, count,
    afterCount: diagnostics.filter(record => "entityChange" in record.data).length,
    summaries: diagnostics.filter(record => record.name === "session.replacement.recovery-summary").map(record => record.data) };
}

run().then(result => process.stdout.write(`A_RESULT ${JSON.stringify({ pid: process.pid, ...result })}\n`))
  .catch(error => { console.error(error); process.exitCode = 1; });
