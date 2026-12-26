import assert from "node:assert/strict";
import test from "node:test";
import { diagnoseTempPathFailure } from "../../src/runtime/tempPathDiagnostic.js";

const failure = "Traceback (most recent call last):\nFileNotFoundError: [Errno 2] No such file or directory: '/tmp/agents.json'";
const options = {
  platform: "win32",
  cwd: "D:\\project with spaces",
  env: { PILOTDECK_WORK_DIR: "D:\\project with spaces\\.pilotdeck\\work\\session" },
};

test("Windows literal /tmp failures include native source and shared destination paths", async () => {
  const result = await diagnoseTempPathFailure(failure, {
    ...options,
    resolveBashTmp: async () => "C:\\Program Files\\Git\\tmp",
  });
  assert.equal(result?.code, "windows_tmp_path_mismatch");
  assert.equal(result?.failedPath, "/tmp/agents.json");
  assert.equal(result?.gitBashPath, "C:\\Program Files\\Git\\tmp\\agents.json");
  assert.equal(result?.suggestedSharedPath, `${options.env.PILOTDECK_WORK_DIR}\\agents.json`);
  assert.match(result!.message, /No command was rewritten or retried/);
});

test("normal failures and non-Windows hosts do not launch diagnostic processes", async () => {
  let probes = 0;
  const resolveBashTmp = async () => { probes++; return undefined; };
  for (const stderr of [
    "", "ModuleNotFoundError: No module named 'example'",
    "FileNotFoundError: [Errno 2] No such file or directory: 'ordinary.json'",
    "FileNotFoundError: [Errno 2] No such file or directory: '/tmp-other/file'",
    "message mentioning /tmp/agents.json",
  ]) {
    assert.equal(await diagnoseTempPathFailure(stderr, { ...options, resolveBashTmp }), undefined);
  }
  assert.equal(await diagnoseTempPathFailure(failure, { ...options, platform: "darwin", resolveBashTmp }), undefined);
  assert.equal(await diagnoseTempPathFailure(failure, { ...options, env: {}, resolveBashTmp }), undefined);
  assert.equal(probes, 0);
});

test("unavailable Git Bash preserves the actionable shared-temp diagnosis", async () => {
  const result = await diagnoseTempPathFailure(failure, {
    ...options, resolveBashTmp: async () => { throw new Error("not installed"); },
  });
  assert.equal(result?.gitBashPath, undefined);
  assert.ok(result?.suggestedSharedPath);
});

test("Windows pathlib reports a quoted path with doubled backslashes", async () => {
  const stderr = failure.replace("/tmp/agents.json", "\\\\tmp\\\\sub dir\\\\agents.json");
  const result = await diagnoseTempPathFailure(stderr, {
    ...options, resolveBashTmp: async () => "C:\\Program Files\\Git\\tmp",
  });
  assert.equal(result?.failedPath, "/tmp/sub dir/agents.json");
  assert.equal(result?.gitBashPath, "C:\\Program Files\\Git\\tmp\\sub dir\\agents.json");
});
