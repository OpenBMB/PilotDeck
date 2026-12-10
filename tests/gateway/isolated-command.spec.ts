import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  isolatedCommandsAvailable,
  runIsolatedCommand,
} from "../../src/agent/collaboration/check.js";

const supported = await isolatedCommandsAvailable();
const skip = !supported && !process.env.PILOTDECK_TEST_REQUIRE_COMMAND_SANDBOX;
const command = "node task.cjs";

test(
  "isolated shell runs Node, writes only approved outputs and denies private input and host network",
  { skip },
  async (t) => {
    assert.ok(supported, "isolated command backend must be usable");
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "pd synthetic 测试-")),
    );
    t.after(() => rm(root, { recursive: true, force: true }));
    const outside = join(root, "neighbor.txt");
    await writeFile(outside, "synthetic private fixture");
    const listener = createServer((s) => s.end());
    await new Promise<void>((resolve) =>
      listener.listen(0, "127.0.0.1", resolve),
    );
    t.after(() => listener.close());
    const port = (listener.address() as AddressInfo).port;
    const script = `
    const fs = require("node:fs"), net = require("node:net"), assert = require("node:assert/strict");
    assert.equal(fs.readFileSync("material.txt", "utf8"), "public");
    const outside = ${JSON.stringify(outside)};
    assert.throws(() => fs.readFileSync(outside), { code: /^(EACCES|EPERM|ENOENT)$/ });
    assert.throws(() => fs.writeFileSync(outside, "changed"), { code: /^(EACCES|EPERM|ENOENT)$/ });
    assert.equal(process.env.PD_SYNTHETIC_PRIVATE_ENV, undefined);
    const sock = net.createConnection({host:"127.0.0.1", port:${port}});
    sock.on("connect", () => { process.exitCode=1; console.log("unexpected connection"); sock.destroy(); });
    sock.setTimeout(1500, () => sock.destroy());
    sock.on("error", () => {});
    fs.writeFileSync("result.txt", "checked");
    console.log("checked");
  `;
    const old = process.env.PD_SYNTHETIC_PRIVATE_ENV;
    process.env.PD_SYNTHETIC_PRIVATE_ENV = "synthetic";
    try {
      const inputs = new Map([
        ["material.txt", Buffer.from("public")],
        ["task.cjs", Buffer.from(script)],
      ]);
      const result = await runIsolatedCommand(inputs, command, undefined, [
        "result.txt",
      ]);
      assert.ok(result.passed, result.log);
      assert.equal(result.outputs.get("result.txt")?.toString(), "checked");
      assert.equal(
        await readFile(outside, "utf8"),
        "synthetic private fixture",
      );
      assert.equal((await runIsolatedCommand(inputs, command)).outputs.size, 0);
    } finally {
      if (old === undefined) delete process.env.PD_SYNTHETIC_PRIVATE_ENV;
      else process.env.PD_SYNTHETIC_PRIVATE_ENV = old;
    }
  },
);

test(
  "file/directory replacements and ordinary nonzero exits preserve the full command delta",
  { skip },
  async () => {
    const files = new Map([
      ["a", Buffer.from("old")],
      ["b/c", Buffer.from("old")],
      [
        "task.cjs",
        Buffer.from(`
    const fs=require("node:fs");
    fs.unlinkSync("a"); fs.mkdirSync("a"); fs.writeFileSync("a/new","one");
    fs.rmSync("b",{recursive:true}); fs.writeFileSync("b","two"); process.exitCode=9;
  `),
      ],
    ]);
    const result = await runIsolatedCommand(
      files,
      command,
      undefined,
      [],
      [],
      true,
      true,
    );
    assert.equal(result.passed, false);
    assert.match(result.log, /^Exit 9/);
    assert.deepEqual([...result.outputs.keys()].sort(), ["a/new", "b"]);
    assert.deepEqual(result.removed.sort(), ["a", "b/c"]);
  },
);

test(
  "cancelled commands discard changes and release the executor",
  { skip, timeout: 20000 },
  async () => {
    const signal = AbortSignal.timeout(1000);
    await assert.rejects(
      runIsolatedCommand(
        new Map(),
        'node -e "setInterval(()=>{},1000)"',
        signal,
      ),
    );
    const next = await runIsolatedCommand(new Map(), 'node -p "40+2"');
    assert.ok(next.passed, next.log);
    assert.match(next.log, /42/);
  },
);

test(
  "multiline shell commands run in order and support Unicode file names",
  { skip },
  async () => {
    const script = ["node first.cjs", "node second.cjs"].join("\n");
    const result = await runIsolatedCommand(
      new Map([
        [
          "first.cjs",
          Buffer.from("require('node:fs').writeFileSync('场次.txt','第一场')"),
        ],
        [
          "second.cjs",
          Buffer.from(
            "if(require('node:fs').readFileSync('场次.txt','utf8')!=='第一场')process.exit(1);console.log('verified')",
          ),
        ],
      ]),
      script,
      undefined,
      ["场次.txt"],
    );
    assert.ok(result.passed, result.log);
    assert.match(result.log, /verified/);
    assert.equal(result.outputs.get("场次.txt")?.toString(), "第一场");
  },
);

test(
  "the POSIX command shell can redirect stderr to the null device",
  { skip: skip || process.platform === "win32" },
  async () => {
    const result = await runIsolatedCommand(
      new Map([["input.txt", Buffer.from("approved")]]),
      "cat input.txt 2>/dev/null",
    );
    assert.ok(result.passed, result.log);
    assert.match(result.log, /approved/);
  },
);
