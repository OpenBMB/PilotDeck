import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function sourceNode(file, predicate) {
  const source = fs.readFileSync(file, "utf8");
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let result;
  function visit(node) { if (predicate(node)) result = node; ts.forEachChild(node, visit); }
  visit(tree);
  assert.ok(result);
  return result.getText(tree);
}

test("notification rejected results log before removing expired subscription", async () => {
  const original = sourceNode("ui/server/services/notification-orchestrator.js",
    node => ts.isFunctionDeclaration(node) && node.name?.text === "sendWebPush");
  const failure = Object.assign(new Error("expired"), { statusCode: 410 });
  const log = [], removed = [];
  const run = vm.runInNewContext(`${original}; sendWebPush`, {
    notificationPreferencesDb: {}, buildPushBody: () => ({}),
    pushSubscriptionsDb: { getSubscriptions: () => [{ endpoint: "fixture", keys_p256dh: "key", keys_auth: "auth" }],
      removeSubscription(value) { assert.equal(log.length, 1); removed.push(value); } },
    webPush: { async sendNotification() { throw failure; } },
    logUiServerCatch: (...args) => log.push(args),
  });
  await run("user", {});
  assert.equal(log[0][0], "ui.server.notifications.web_push");
  assert.equal(log[0][1], failure);
  assert.deepEqual(removed, ["fixture"]);
});

test("late capability failures log without updating the retired catalog", async () => {
  const declaration = sourceNode("ui/src/composition/modules/staffdeck/vendor/DistillPage.tsx",
    node => ts.isVariableDeclaration(node) && node.name.getText() === "refreshCapabilityCatalog");
  const tree = ts.createSourceFile("callback.ts", `const ${declaration};`, ts.ScriptTarget.Latest, true);
  const callback = tree.statements[0].declarationList.declarations[0].initializer.arguments[0].getText(tree);
  const js = ts.transpileModule(`(${callback})`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  const ref = { current: 0 }, failures = [], updates = [];
  const original = new Error("catalog unavailable");
  const run = vm.runInNewContext(js, { active: true, capabilityCatalogRequestRef: ref, TENANT_ID: "fixture", agentQuery: "",
    api: { async get() { ref.current++; throw original; } }, logUiCatch: (...args) => failures.push(args),
    setTools: value => updates.push(value), setGeneralSkills: value => updates.push(value),
    setKnowledgeBases: value => updates.push(value), setSopSkills: value => updates.push(value),
  });
  await run();
  assert.equal(failures.length, 4);
  assert.ok(failures.every(([, error]) => error === original));
  assert.deepEqual(updates, []);
});
