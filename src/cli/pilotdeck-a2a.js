#!/usr/bin/env node
import { Console } from "node:console";
import { realpathSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { startA2AServer } from "../adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../permission/A2AServerScope.js";
import { createA2AServerContinuationPolicy, createA2AServerTaskTokenVerifier } from "../permission/A2AServerContinuationPolicy.js";
import { logCaughtError } from "../composition/catchLogging.js";
export async function runA2ACli(options = {}) {
    const env = options.env ?? process.env;
    const argv = options.argv ?? [];
    if (argv.length % 2 !== 0)
        throw new Error("Usage: pilotdeck-a2a --project-root directory --port number --skills comma-separated");
    const args = new Map();
    for (let i = 0; i < argv.length; i += 2) {
        if (!["--project-root", "--port", "--host", "--skills", "--wait", "--wait-prompt", "--wait-ttl-ms"].includes(argv[i]) || args.has(argv[i]))
            throw new Error("Unknown or duplicate A2A argument");
        args.set(argv[i], argv[i + 1]);
    }
    const projectRoot = await realpath(resolve(args.get("--project-root") ?? process.cwd()));
    if (!(await stat(projectRoot)).isDirectory())
        throw new Error("A2A project root must be a directory");
    const port = Number(args.get("--port") ?? 3001);
    if (!Number.isSafeInteger(port) || port < 0 || port > 65535)
        throw new Error("Invalid A2A port");
    const skills = args.get("--skills");
    if (skills === undefined)
        throw new Error("Explicit --skills and PILOTDECK_A2A_TOKEN configuration are required");
    const scope = await createA2AServerScope({ token: env.PILOTDECK_A2A_TOKEN, projectRoot,
        skills: skills ? skills.split(",").map(skill => skill.trim()) : [] });
    const kind = args.get("--wait");
    if (kind !== undefined && !["input", "permission", "auth"].includes(kind))
        throw new Error("Invalid A2A wait kind");
    if (!kind && (args.has("--wait-prompt") || args.has("--wait-ttl-ms")))
        throw new Error("Wait options require --wait");
    const continuation = kind ? createA2AServerContinuationPolicy({ kind: kind,
        prompt: args.get("--wait-prompt") ?? (kind === "auth" ? "Authenticate with the host task credential to continue." : "Provide a response to continue."),
        ...(args.has("--wait-ttl-ms") ? { ttlMs: Number(args.get("--wait-ttl-ms")) } : {}),
        ...(kind === "auth" ? { authVerifier: createA2AServerTaskTokenVerifier(env.PILOTDECK_A2A_TASK_TOKEN) } : {}) }) : undefined;
    const { createLocalGateway } = await import("./createLocalGateway.js");
    const root = createLocalGateway({ projectRoot, fallbackProjectRoot: projectRoot, env, interactionProfile: "interactive" });
    let server;
    let failed = false;
    let primary;
    let stop;
    const stopped = new Promise(resolve => { stop = resolve; });
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    try {
        server = await startA2AServer({ gateway: root.gateway, scope, port, host: args.get("--host"), continuation,
            facts: { read: (input, history) => root.registry.readA2AServerTask(input, history),
                admit: input => root.registry.admitA2AServerTask(input), append: fact => root.registry.appendA2AServerTaskEvent(fact),
                suspend: input => root.registry.suspendA2AServerTask(input), consume: input => root.registry.consumeA2AServerTask(input),
                release: input => root.registry.releaseA2AServerTaskWait(input) },
            prepare: async (sessionKey, selectedSkills) => {
                await root.prepareA2AServerSession({ sessionKey, projectKey: projectRoot, workspaceCwd: projectRoot, skills: selectedSkills });
            } });
        console.error(`PilotDeck A2A listening at ${server.endpoint}`);
        await stopped;
    }
    catch (error) {
        failed = true;
        primary = error;
    }
    finally {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
        const results = await Promise.allSettled([Promise.resolve().then(() => server?.dispose())]);
        results.push(...await Promise.allSettled([Promise.resolve().then(() => root.dispose())]));
        const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
        if (failures.length)
            throw new AggregateError(failed ? [primary, ...failures] : failures, "A2A CLI cleanup failed", failed ? { cause: primary } : undefined);
    }
    if (failed)
        throw primary;
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(resolve(process.argv[1]))).href) {
    globalThis.console = new Console({ stdout: process.stderr, stderr: process.stderr });
    try {
        await runA2ACli({ argv: process.argv.slice(2) });
    }
    catch (cause) {
        logCaughtError("a2a.cli.failed", cause, "warn");
        process.exitCode = 1;
    }
}
