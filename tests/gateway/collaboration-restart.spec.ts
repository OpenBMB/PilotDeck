import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import {
  rememberTurn,
  resumeCollaborationTurns,
} from "../../src/agent/collaboration/restart.js";
import { sanitizeSessionIdForPath } from "../../src/session/index.js";

test("restart resumes an unfinished Web delegation once, respecting queued guidance and endpoint changes", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "collaboration-restart-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const chats = join(home, "chats");
  await mkdir(chats);
  await mkdir(join(home, "pending-inputs"));
  for (const name of [
    "pending",
    "private",
    "stopped",
    "continuing",
    "between-handoffs",
  ]) {
    const session = "web:" + name,
      turn = "first",
      safe = sanitizeSessionIdForPath(session),
      transcript = join(chats, safe + ".jsonl");
    await rememberTurn(home, {
      session,
      turn,
      project: home,
      cwd: home,
      transcript,
      trust: name === "private" ? "changed" : "current",
      mode: "default",
      attempts: 0,
      ownerPid: 2147483647,
    });
    await writeFile(
      transcript,
      JSON.stringify({
        type: name === "stopped" ? "turn_result" : "accepted_input",
        turnId: turn,
      }),
    );
    await writeFile(
      transcript + ".collaboration.json",
      JSON.stringify(
        name === "between-handoffs"
          ? [
              {
                turn,
                id: "prepared",
                sandboxId: "sandbox",
                state: "accepted",
                report: "Safe workspace ready.",
              },
            ]
          : [{ turn, state: "running" }],
      ),
    );
    if (name === "pending")
      await writeFile(
        join(home, "pending-inputs", safe + ".json"),
        JSON.stringify({ items: [{ id: "adjust" }] }),
      );
  }
  const resumed: string[] = [];
  const run = () =>
    resumeCollaborationTurns(
      home,
      {
        async *submitTurn(input) {
          resumed.push(input.sessionKey);
          if (input.sessionKey.endsWith("between-handoffs"))
            assert.match(String(input.message), /Safe workspace ready/);
          assert.equal(input.mode, "default");
          assert.equal(input.syntheticMessages?.[0].text, "current");
        },
      },
      () => {},
      (ticket) => ticket.trust === "current",
    );
  await Promise.all([run(), run()]);
  await run();
  assert.deepEqual(resumed.sort(), ["web:between-handoffs", "web:continuing"]);
});
