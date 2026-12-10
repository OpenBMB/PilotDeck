import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import test from "node:test";
import { isolatedCommandsAvailable } from "../../src/agent/collaboration/check.js";

test(
  "an unexpected Gateway exit stops a running command and cleans its disposable workspace",
  { timeout: 30000 },
  async (t) => {
    if (
      !(await isolatedCommandsAvailable()) &&
      !process.env.PILOTDECK_TEST_REQUIRE_COMMAND_SANDBOX
    )
      return t.skip();
    const dir = await realpath(
      await mkdtemp(
        join(
          process.platform === "darwin" ? "/private/tmp" : tmpdir(),
          "pd-lifetime-",
        ),
      ),
    );
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(join(dir, ".tmp"));
    await writeFile(
      join(dir, "task.cjs"),
      `
    const subprocess=require("node:child_process").spawn(process.execPath,["-e","setInterval(()=>{},1000)"],{stdio:"inherit"});
    require("node:fs").writeFileSync("ready", String(subprocess.pid));
    setInterval(()=>{},1000);
  `,
    );
    const target =
      process.platform === "win32" ? "windowsCommand" : "posixCommand";
    const backend = new URL(
      "../../src/agent/collaboration/" + target + ".js",
      import.meta.url,
    );
    if (!existsSync(backend))
      backend.pathname = backend.pathname.replace(/\.js$/, ".ts");
    const broker = spawn(
      process.execPath,
      [
        ...process.execArgv.filter((a) => a !== "--test"),
        "--input-type=module",
        "-e",
        `const backend=await import(${JSON.stringify(backend.href)});const r=await (backend.runWindowsCommand||backend.runPosixCommand)(process.argv[1],"node task.cjs"); if(!r.passed) throw Error(r.log);`,
        dir,
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    let error = "";
    broker.stderr.on("data", (b) => {
      error += b;
    });
    t.after(() => {
      if (broker.exitCode === null && !broker.killed) broker.kill("SIGKILL");
    });
    const ready = join(dir, "ready");
    const deadline = Date.now() + 15000;
    while (
      !existsSync(ready) &&
      broker.exitCode === null &&
      Date.now() < deadline
    )
      await sleep(50);
    assert.ok(existsSync(ready), error || "isolated grandchild did not start");
    const child = Number(await readFile(ready, "utf8"));
    const exited = new Promise<void>((resolve) =>
      broker.once("close", () => resolve()),
    );
    broker.kill("SIGKILL");
    await exited;
    for (let i = 0; i < 100 && existsSync(dir); i++) await sleep(50);
    assert.equal(
      existsSync(dir),
      false,
      "orphaned workspace entries: " +
        JSON.stringify(await readdir(dir).catch(() => [])),
    );
    // Linux PIDs inside bubblewrap are private to the task namespace.
    if (process.platform !== "linux") {
      for (let i = 0; i < 80; i++) {
        try {
          process.kill(child, 0);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "ESRCH") return;
          throw e;
        }
        await sleep(50);
      }
      assert.fail("orphaned command descendant");
    }
  },
);
