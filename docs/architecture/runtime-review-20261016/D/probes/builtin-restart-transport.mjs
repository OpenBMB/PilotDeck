import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const { createAgentLoopSidecarRuntimeFactory, createTcpAgentLoopSidecarConnectionFactory } = await import(pathToFileURL(resolve(root, "src/agent/index.ts")));

export async function startBuiltinRestart(directory) {
  assert(directory.startsWith(resolve(here, "../artifacts") + "/"));
  const state = {hostPid: process.pid, lifecycle: [], wire: [], reconnects: [], reconciliations: []};
  const children = [];
  function start(instance, port) {
    const env = {...process.env, D_PROCESS_COMMIT_RECEIPTS: "1"};
    delete env.NODE_OPTIONS;
    const child = spawn(process.execPath, ["--import", "tsx", resolve(here, "sidecar-process-restart.mjs"), "--child", instance, String(port)], {
      cwd: root, env, stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    const record = {child, stdout: "", stderr: ""};
    record.exit = new Promise(resolveExit => child.once("exit", (code, signal) => {
      const event = {kind: "exit", pid: child.pid, code, signal};
      state.lifecycle.push(event);
      resolveExit(event);
    }));
    children.push(record);
    child.stdout.on("data", bytes => {record.stdout += bytes;});
    child.stderr.on("data", bytes => {record.stderr += bytes;});
    record.ready = new Promise((resolveReady, reject) => {
      child.once("error", reject);
      child.on("message", message => {
        state.lifecycle.push(message);
        if (message.kind === "ready") resolveReady(message.address);
      });
      record.exit.then(event => reject(new Error("Sidecar exited before ready: " + JSON.stringify(event))));
    });
    return record;
  }
  const timer = setTimeout(() => {
    for (const {child} of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }, 20000);
  async function dispose() {
    try {
      for (const record of children) {
        if (record.child.exitCode === null && record.child.signalCode === null) record.child.kill("SIGTERM");
        await record.exit;
        await writeFile(resolve(directory, record.child.pid + ".stderr.log"), record.stderr);
        assert.throws(() => process.kill(record.child.pid, 0), error => error.code === "ESRCH");
      }
      await writeFile(resolve(directory, "process-restart.json"), JSON.stringify(state, null, 2) + "\n");
    } finally { clearTimeout(timer); }
  }
  try {
    const first = start("builtin-instance-a", 0);
    const address = await first.ready;
    const connect = createTcpAgentLoopSidecarConnectionFactory({...address, connectTimeoutMs: 1000});
    const incoming = new Map();
    const wrap = active => ({
      async send(message) {
        state.wire.push({direction: "host-send", message: structuredClone(message)});
        const request = incoming.get(message.inReplyTo);
        if (!state.restartDone && request?.module === "turn" && request.payload?.operation === "persist_message"
          && request.payload.message?.content?.some(block => block.type === "tool_result")) {
          assert(message.payload?.receipt, "Inject only after an actual Host durable receipt.");
          state.restartDone = true;
          state.capturedRequest = structuredClone(request);
          state.capturedResponse = structuredClone(message);
          state.lifecycle.push({kind: "kill-after-host-commit-before-send", pid: first.child.pid});
          first.child.kill("SIGKILL");
          await first.exit;
          await start("builtin-instance-b", address.port).ready;
          await active.close("D_builtin_restart");
          throw new Error("D builtin result receipt response lost after durable commit");
        }
        return active.send(message);
      },
      async *receive() {
        for await (const message of active.receive()) {
          state.wire.push({direction: "host-receive", message: structuredClone(message)});
          if (message.kind === "request") incoming.set(message.messageId, message);
          yield message;
        }
      },
      async reconnect(input) {
        state.reconnects.push(structuredClone(input));
        return wrap(await active.reconnect(input));
      },
      close: reason => active.close(reason),
    });
    const factory = createAgentLoopSidecarRuntimeFactory({
      connect: async input => wrap(await connect(input)),
      reconcileResultUnknown: async unknown => {
        state.reconciliations.push(structuredClone(unknown));
        return undefined;
      },
    });
    return {factory, state, dispose};
  } catch (error) { await dispose(); throw error; }
}
