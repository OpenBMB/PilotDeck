#!/usr/bin/env node
import { Console } from "node:console";
import { realpathSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Readable, Writable } from "node:stream";
import type { AcpGatewayAdapter } from "../adapters/acp/AcpGatewayAdapter.js";
import type { CreateLocalGatewayOptions, CreateLocalGatewayResult } from "./createLocalGateway.js";
import { RuntimeEntityStore } from "../agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { logCaughtError } from "../composition/catchLogging.js";

type Root = Pick<CreateLocalGatewayResult, "gateway" | "prepareAcpSession" | "dispose">
  & Partial<Pick<CreateLocalGatewayResult, "loadAcpSession">>;
type Options = {
  argv?: string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  input?: Readable;
  output?: Writable;
  signals?: { on(event: "SIGINT" | "SIGTERM", listener: () => void): unknown;
    off(event: "SIGINT" | "SIGTERM", listener: () => void): unknown };
  createRoot?: (options: CreateLocalGatewayOptions) => Root | Promise<Root>;
};

/** Runs one host-owned connection. Importing this module acquires no resources. */
export async function runAcpCli(options: Options = {}): Promise<void> {
  const argv = options.argv ?? [];
  if (argv.length !== 0 && (argv.length !== 2 || argv[0] !== "--project-root" || !argv[1])) {
    throw new Error("Usage: pilotdeck-acp [--project-root directory]");
  }
  const projectRoot = await realpath(resolve(options.cwd ?? process.cwd(), argv[1] ?? "."));
  if (!(await stat(projectRoot)).isDirectory()) throw new Error("ACP project root must be a directory");
  const signals = options.signals ?? process;
  const failures: unknown[] = [];
  let root: Root | undefined;
  let transport: import("../adapters/acp/AcpStdioTransport.js").AcpStdioTransport | undefined;
  let interrupted: NodeJS.Signals | undefined;
  const stop = (signal: NodeJS.Signals) => {
    interrupted ??= signal;
    if (transport) void transport.stop().catch(cause => { logCaughtError("acp.cli.signal_stop", cause, "warn", { signal }); });
  };
  const sigint = () => stop("SIGINT"); const sigterm = () => stop("SIGTERM");
  signals.on("SIGINT", sigint); signals.on("SIGTERM", sigterm);
  try {
    const createRoot = options.createRoot ?? (await import("./createLocalGateway.js")).createLocalGateway;
    const entityStore = new RuntimeEntityStore();
    root = await createRoot({ projectRoot, fallbackProjectRoot: projectRoot,
      env: options.env ?? process.env, interactionProfile: "interactive", entityStore });
    const [{ AcpGatewayAdapter: Adapter }, { AcpStdioTransport: Transport }] = await Promise.all([
      import("../adapters/acp/AcpGatewayAdapter.js"), import("../adapters/acp/AcpStdioTransport.js"),
    ]);
    const ownedRoot = root;
    transport = new Transport({ input: options.input ?? process.stdin, output: options.output ?? process.stdout,
      createAdapter: callbacks => new Adapter({ ...callbacks, projectKey: projectRoot, gateway: ownedRoot.gateway,
        observation: new RuntimeObservation({ projectId: projectRoot }, entityStore),
        prepareSession: input => ownedRoot.prepareAcpSession({ ...input, projectKey: projectRoot }),
        ...(ownedRoot.loadAcpSession ? { loadSession: input => ownedRoot.loadAcpSession!({ ...input, projectKey: projectRoot }) } : {}),
      } satisfies ConstructorParameters<typeof AcpGatewayAdapter>[0]) });
    transport.start();
    if (interrupted) void transport.stop().catch(cause => { logCaughtError("acp.cli.interrupted_stop", cause, "warn", { signal: interrupted }); });
    await transport.completed;
  } catch (cause) { logCaughtError("acp.cli.run", cause, "warn"); failures.push(cause); }
  finally {
    if (transport) {
      try { await transport.stop(); }
      catch (cause) { logCaughtError("acp.cli.transport_release", cause, "warn"); if (!failures.includes(cause)) failures.push(cause); }
    }
    if (root) {
      try { await root.dispose(); }
      catch (cause) { logCaughtError("acp.cli.root_release", cause, "warn"); failures.push(cause); }
    }
    signals.off("SIGINT", sigint); signals.off("SIGTERM", sigterm);
  }
  if (failures.length) throw failures.length === 1 ? failures[0] : new AggregateError(failures, "ACP CLI cleanup failed");
  if (interrupted) throw new Error(`ACP CLI stopped by ${interrupted}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(resolve(process.argv[1]))).href) {
  globalThis.console = new Console({ stdout: process.stderr, stderr: process.stderr });
  try { await runAcpCli({ argv: process.argv.slice(2) }); }
  catch (cause) { logCaughtError("acp.cli.failed", cause, "warn"); process.exitCode = 1; }
}
