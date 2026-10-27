import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createCronRuntime, defaultCronConfig } from "../../src/cron/index.js";
import type { CronCreateInput, CronTask, CronUpdateInput } from "../../src/cron/protocol/types.js";
import { resolveCronPaths } from "../../src/cron/storage/CronPaths.js";
import { CronTaskStore } from "../../src/cron/storage/CronTaskStore.js";

const projectKey = "/tmp/w5-cron-schedule-discriminant";
const now = new Date("2026-10-27T00:00:00.000Z");
const unknownSchedule = { type: "unknown", expression: "0 9 * * *", runAt: "2026-10-28T09:00:00.000Z" };
function task(schedule: CronTask["schedule"]): CronTask {
  return { schemaVersion: 1, taskId: "original", message: "original", schedule,
    status: "scheduled", sessionKey: "cron:original", channelKey: "cron", projectKey,
    createdAt: now.toISOString(), updatedAt: now.toISOString(), revision: 0 };
}
function fixture() {
  const pilotHome = mkdtempSync(join(tmpdir(), "w5-cron-enum-"));
  const paths = resolveCronPaths({ pilotHome, projectKey });
  mkdirSync(paths.projectDir, { recursive: true });
  return { pilotHome, paths, store: new CronTaskStore(paths),
    close: () => rmSync(pilotHome, { recursive: true, force: true }) };
}

test("Cron store refuses persisted unknown schedule without rewriting it on read or mutation", async () => {
  const f = fixture();
  try {
    const bytes = JSON.stringify({ schemaVersion: 1, tasks: [task(unknownSchedule as CronTask["schedule"])] });
    writeFileSync(f.paths.tasksFile, bytes);
    await assert.rejects(f.store.getTask("original"), /Invalid cron task record; recovery is required/);
    await assert.rejects(f.store.putTask(task({ type: "once", runAt: "2026-10-28T09:00:00.000Z" })), /Invalid cron task record; recovery is required/);
    assert.equal(readFileSync(f.paths.tasksFile, "utf8"), bytes);
  } finally { f.close(); }
});

test("Cron store refuses unknown schedules from put, replace and update without changing valid records", async () => {
  const f = fixture();
  try {
    await f.store.putTask(task({ type: "once", runAt: "2026-10-28T09:00:00.000Z" }));
    const bytes = readFileSync(f.paths.tasksFile, "utf8");
    const invalid = task(unknownSchedule as CronTask["schedule"]);
    for (const mutate of [() => f.store.putTask(invalid), () => f.store.replaceTask(invalid),
      () => f.store.updateTask("original", () => invalid)]) {
      await assert.rejects(mutate(), /Invalid cron task record; recovery is required/);
      assert.equal(readFileSync(f.paths.tasksFile, "utf8"), bytes);
    }
  } finally { f.close(); }
});

test("Cron store preserves legal once and cron schedules", async () => {
  const f = fixture();
  try {
    for (const schedule of [{ type: "once", runAt: "2026-10-28T09:00:00.000Z" },
      { type: "cron", expression: "0 9 * * *", timezone: "UTC" }] satisfies CronTask["schedule"][]) {
      await f.store.putTask(task(schedule));
      assert.deepEqual((await f.store.getTask("original"))?.schedule, schedule);
    }
  } finally { f.close(); }
});

test("Cron commands refuse unknown schedule types before creating or updating persisted state", async () => {
  const f = fixture();
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: f.pilotHome,
    projectKey, store: f.store, now: () => now, uuid: () => "original", skipToolCreation: true });
  try {
    const created = await runtime.createTask({ message: "original", projectKey,
      schedule: { type: "once", runAt: "2026-10-28T09:00:00.000Z" } });
    const original = await f.store.getTask("original");
    const bytes = readFileSync(f.paths.tasksFile, "utf8");
    await assert.rejects(runtime.createTask({ message: "invalid", projectKey,
      schedule: unknownSchedule as CronCreateInput["schedule"] }), /Unsupported Cron schedule type/);
    await assert.rejects(runtime.updateTask({ taskId: created.task.taskId, projectKey,
      expectedRevision: 0, message: "invalid", schedule: unknownSchedule as CronUpdateInput["schedule"] }), /Unsupported Cron schedule type/);
    assert.equal(readFileSync(f.paths.tasksFile, "utf8"), bytes);
    assert.deepEqual(await f.store.getTask("original"), original);
  } finally { await runtime.stop(); f.close(); }
});

test("Cron commands retain legal cron creation, once update and delay conversion", async () => {
  const f = fixture();
  let sequence = 0;
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: f.pilotHome,
    projectKey, store: f.store, now: () => now, uuid: () => `task-${++sequence}`, skipToolCreation: true });
  try {
    const cron = await runtime.createTask({ message: "cron", projectKey,
      schedule: { type: "cron", expression: "0 9 * * *", timezone: "UTC" } });
    assert.deepEqual(cron.task.schedule, { type: "cron", expression: "0 9 * * *", timezone: "UTC" });
    const once = { type: "once", runAt: "2026-10-28T09:00:00.000Z" } as const;
    const updated = await runtime.updateTask({ taskId: cron.task.taskId, projectKey,
      expectedRevision: 0, message: "once", schedule: once });
    assert.equal(updated.updated, true);
    if (updated.updated) { assert.deepEqual(updated.task.schedule, once); assert.equal(updated.task.revision, 1); }
    const delay = await runtime.createTask({ message: "delay", projectKey,
      schedule: { type: "delay", amount: 1, unit: "hour" } });
    assert.deepEqual(delay.task.schedule, { type: "once", runAt: "2026-10-27T01:00:00.000Z" });
  } finally { await runtime.stop(); f.close(); }
});
