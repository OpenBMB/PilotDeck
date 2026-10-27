#!/usr/bin/env node
import { logCaughtError } from "../composition/catchLogging.js";
import { RuntimeEntityStore } from "../agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { resolve } from "node:path";
import { connectRemoteGatewayIfAvailable } from "../gateway/index.js";
import { CliChannel, TuiChannel } from "../adapters/index.js";
import { migrateSkillsToPilotDeck, } from "../extension/skills/index.js";
import { loadPilotConfig, resolvePilotHome } from "../pilot/index.js";
import { createLocalGateway } from "./createLocalGateway.js";
import { startPilotDeckServer } from "./pilotdeckServer.js";
import { installGlobalProxy, reinstallGlobalProxy } from "./proxy.js";
import { createShutdownAndExit } from "./shutdownCoordinator.js";
import { createTelemetryCollector } from "../telemetry/index.js";
import { createProjectSessionDataPlane, createProjectSessionSearchPort, createProjectSessionReadSideBundle, } from "../session/index.js";
import { ProjectAutomationBundle } from "./ProjectAutomationBundle.js";
import { collectModuleAssemblyAssociations } from "./ModuleAssemblyAssociation.js";
import { PilotDeckServerShutdownBundle } from "./PilotDeckServerShutdownBundle.js";
import { PilotDeckServerBootstrapBundle } from "./PilotDeckServerBootstrapBundle.js";
import { ChannelAdapterBundle } from "./ChannelAdapterBundle.js";
import { runSdkCli } from "./sdkCli.js";
import { startLocalKnowledgeRuntime } from '../composition/localKnowledgeRuntime.mjs';
await installGlobalProxy();
async function main(argv = process.argv.slice(2)) {
    const command = argv[0];
    if (command === "trace") {
        await (await import("./traceCli.js")).runTraceCli(argv.slice(1));
        return;
    }
    if (command === "run" || command === "resume" || command === "sessions" || command === "settings" || command === "help" || command === "--help" || command === "-h") {
        await runSdkCli(argv);
        return;
    }
    if (command === "server") {
        const projectRoot = process.cwd();
        const env = process.env;
        const pilotHome = resolvePilotHome(env);
        const snapshot = loadPilotConfig({ projectRoot, env });
        const telemetry = createTelemetryCollector({
            env, pilotHome,
            enabled: snapshot.config.telemetry?.enabled,
        });
        // Apply proxy from config (env-based proxy from top-level installGlobalProxy
        // takes precedence; this fills in when only pilotdeck.yaml has a proxy).
        if (snapshot.config.proxy?.url) {
            await installGlobalProxy(snapshot.config.proxy.url);
        }
        let deferredBroadcast;
        let serverRef;
        const entityStore = new RuntimeEntityStore();
        const sessionDataPlane = createProjectSessionDataPlane({ projectId: projectRoot,
            observation: new RuntimeObservation({ projectId: projectRoot }, entityStore) });
        const sessionCatalog = sessionDataPlane.catalog;
        const sessionSearch = sessionDataPlane.search;
        const readSide = createProjectSessionReadSideBundle({
            storageProvider: sessionDataPlane.persistence,
            sessionCatalog,
        });
        const sessionTranscriptReader = readSide.transcriptReader;
        const automation = new ProjectAutomationBundle({
            moduleAssembly: collectModuleAssemblyAssociations([sessionDataPlane, readSide, sessionDataPlane.persistence, sessionCatalog, sessionTranscriptReader]),
            config: snapshot.config,
            pilotHome,
            telemetry,
            entityObservationSink: entityStore,
            alwaysOnLogger: {
                info: (message, data) => console.log(`[always-on] ${message}${data ? ` ${JSON.stringify(data)}` : ""}`),
                warn: (message, data) => console.warn(`[always-on] ${message}${data ? ` ${JSON.stringify(data)}` : ""}`),
            },
            cronLogger: {
                info: (message, data) => console.log(`[cron] ${message}${data ? ` ${JSON.stringify(data)}` : ""}`),
                warn: (message, data) => console.warn(`[cron] ${message}${data ? ` ${JSON.stringify(data)}` : ""}`),
            },
            onWorktreeCreated: (runId, cwd) => {
                deferredBroadcast?.("worktree_created", { runId, cwd });
            },
            onWorktreeRemoved: (cwd) => {
                deferredBroadcast?.("worktree_removed", { cwd });
            },
            onAlwaysOnTurnEvent: (sessionKey, channelKey, event) => {
                deferredBroadcast?.("always-on:turn-event", { sessionKey, channelKey, event });
            },
            onCronTurnEvent: (sessionKey, channelKey, event) => {
                deferredBroadcast?.("always-on:turn-event", { sessionKey, channelKey, event });
            },
            onCronResultDelivery: (delivery) => {
                void serverRef?.deliverCronResult(delivery)
                    .then((delivered) => {
                    if (!delivered) {
                        console.warn(`[cron] result delivery was not handled task=${delivery.taskId} run=${delivery.runId}`);
                    }
                })
                    .catch((error) => {
                    logCaughtError("cli/pilotdeck.main.automation:93", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                });
            },
            sessionCatalog,
            sessionTranscriptReader,
        });
        const initialAutomation = automation.getInitialGatewayOptions();
        const { gateway, configStore, dispose: disposeGateway, ready: gatewayReady, getRootModuleAssemblySnapshot, bindServer, isProjectBusy, updateSubsystems, getPublicHostCapabilities, getPublicApprovals, } = createLocalGateway({
            projectRoot,
            pilotHome,
            env,
            fallbackProjectRoot: pilotHome,
            ...initialAutomation,
            telemetry,
            sessionCatalog,
            sessionDataPlane,
            entityStore,
        });
        let knowledge;
        const knowledgeAbort = new AbortController();
        const abortKnowledgeStartup = () => knowledgeAbort.abort();
        process.once('SIGINT', abortKnowledgeStartup);
        process.once('SIGTERM', abortKnowledgeStartup);
        let stopReloads = async () => { };
        const disposeWithKnowledge = async () => {
            process.removeListener('SIGINT', abortKnowledgeStartup);
            process.removeListener('SIGTERM', abortKnowledgeStartup);
            await withMainCleanup(() => stopReloads(), async () => {
                await withMainCleanup(() => disposeGateway(), () => knowledge?.stop());
            });
        };
        const bootstrap = new PilotDeckServerBootstrapBundle({
            automation: {
                start: () => automation.start(),
                stop: () => withMainCleanup(() => stopReloads(), () => automation.stop()),
            },
            disposeGateway: disposeWithKnowledge,
            telemetry,
            warn: (message, error) => console.warn(message, String(error)),
        });
        await bootstrap.run(async () => {
            if (env.PILOTDECK_KM_MANAGED_BY_WEB !== '1') {
                const results = await Promise.allSettled([gatewayReady, (async () => {
                        knowledge = await startLocalKnowledgeRuntime(snapshot.config.modules?.knowledge, { env, signal: knowledgeAbort.signal,
                            onExit: error => { console.error('[knowledge]', error.message); process.emit('SIGTERM'); } });
                    })()]);
                for (const result of results)
                    if (result.status === 'rejected')
                        throw result.reason;
            }
            else {
                await gatewayReady;
            }
            knowledgeAbort.signal.throwIfAborted();
            automation.attach({
                moduleAssembly: getRootModuleAssemblySnapshot(),
                agentGateway: gateway,
                isProjectBusy,
                updateSubsystems,
            });
            await bootstrap.startAutomation();
            knowledgeAbort.signal.throwIfAborted();
        });
        // --- Subsystem hot-reload on config change ---
        let reloadChain = Promise.resolve();
        let reloadsClosed = false;
        const unsubscribeReload = configStore.subscribe((event) => {
            if (reloadsClosed)
                return;
            if (event.changedPaths.some((p) => p.startsWith("telemetry.") || p === "telemetry")) {
                telemetry.setEnabled(event.nextSnapshot.config.telemetry?.enabled ?? false);
            }
            const aoChanged = event.changedPaths.some((p) => p.startsWith("alwaysOn.") || p === "alwaysOn");
            const cronChanged = event.changedPaths.some((p) => p.startsWith("cron.") || p === "cron");
            const proxyChanged = event.changedPaths.some((p) => p.startsWith("proxy.") || p === "proxy");
            const adapterChanged = event.changedPaths.some((p) => p.startsWith("adapters."));
            if (proxyChanged) {
                const proxyConfig = event.nextSnapshot.config.proxy;
                reloadChain = reloadChain
                    .then(() => reinstallGlobalProxy(proxyConfig?.url, proxyConfig?.noProxy))
                    .then(() => undefined)
                    .catch((error) => {
                    logCaughtError("cli/pilotdeck.main.proxy_reload", error, () => "warn", {});
                });
            }
            if (adapterChanged) {
                reloadChain = reloadChain
                    .then(() => handleAdapterHotReload(event.nextSnapshot.config))
                    .catch((err) => { logCaughtError("cli/pilotdeck.main:158", err, () => err instanceof Error && (err.name === "AbortError" || err.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
            }
            if (!aoChanged && !cronChanged)
                return;
            reloadChain = reloadChain
                .then(() => handleSubsystemReload(aoChanged, cronChanged, event.nextSnapshot.config))
                .catch((err) => { logCaughtError("cli/pilotdeck.main:169", err, () => err instanceof Error && (err.name === "AbortError" || err.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; });
        });
        let reloadDrain;
        stopReloads = () => {
            if (reloadDrain)
                return reloadDrain;
            reloadsClosed = true;
            reloadDrain = withMainCleanup(() => unsubscribeReload(), () => reloadChain);
            return reloadDrain;
        };
        async function handleSubsystemReload(aoChanged, cronChanged, config) {
            const status = await automation.reload({
                config,
                alwaysOnChanged: aoChanged,
                cronChanged,
            });
            const parts = [];
            if (aoChanged)
                parts.push(`always-on=${status.alwaysOn ? "started" : "stopped"}`);
            if (cronChanged)
                parts.push(`cron=${status.cron ? "started" : "stopped"}`);
            console.log(`[pilotdeck] Subsystem hot-reload complete: ${parts.join(", ")}`);
        }
        const channelAdapters = new ChannelAdapterBundle({ pilotHome });
        // --- Adapter hot-reload ---
        async function hotStartWeixinChannel() {
            if (!serverRef)
                return;
            await channelAdapters.hotStartWeixin(serverRef);
        }
        async function handleAdapterHotReload(config) {
            if (!serverRef)
                return;
            const parts = await channelAdapters.reload(serverRef, config);
            if (parts.length) {
                console.log(`[pilotdeck] Adapter hot-reload complete: ${parts.join(", ")}`);
            }
        }
        // --- Server startup ---
        const server = await bootstrap.run(async () => {
            const envPort = Number.parseInt(env.PILOTDECK_GATEWAY_PORT ?? "", 10);
            const host = readStringFlag(argv, "--host") ?? env.PILOTDECK_GATEWAY_HOST;
            const allowRemoteHost = env.PILOTDECK_GATEWAY_ALLOW_REMOTE === "1";
            const startupChannels = await channelAdapters.createStartupAdapters(snapshot.config);
            knowledgeAbort.signal.throwIfAborted();
            const nextServer = await startPilotDeckServer({
                entityObservationSink: entityStore, projectId: projectRoot,
                publicHostCapabilities: (principal) => getPublicHostCapabilities(principal),
                publicApprovals: getPublicApprovals(),
                gateway,
                port: readPort(argv) ?? (Number.isFinite(envPort) ? envPort : 18789),
                host,
                allowRemoteHost,
                token: env.PILOTDECK_GATEWAY_TOKEN || env.PILOTDECK_TOKEN,
                staticAssetsPath: resolve(projectRoot, "ui/dist"),
                feishu: startupChannels.feishu,
                weixin: startupChannels.weixin,
                qq: startupChannels.qq,
                channels: startupChannels.channels,
                config: snapshot.config,
                pilotHome,
                sessionSearch,
            });
            try {
                knowledgeAbort.signal.throwIfAborted();
                serverRef = nextServer;
                gateway.setPrepareWeixinLogin?.(async () => {
                    const requestedAt = new Date().toISOString();
                    if (!serverRef) {
                        return { requested: false, requestedAt, reason: "unsupported" };
                    }
                    await hotStartWeixinChannel();
                    return { requested: true, requestedAt };
                });
                bindServer(nextServer);
                knowledgeAbort.signal.throwIfAborted();
                deferredBroadcast = (name, payload) => nextServer.broadcastNotification(name, payload);
                return nextServer;
            }
            catch (error) {
                serverRef = undefined;
                return await withMainCleanup(() => { throw error; }, () => nextServer.close());
            }
        });
        console.log(`PilotDeck server listening: ${server.url}`);
        console.log(`WebSocket: ${server.wsUrl}`);
        if (server.tokenPath) {
            console.log(`Token: ${server.tokenPath}`);
        }
        const shutdown = new PilotDeckServerShutdownBundle({
            automation,
            closeServer: () => server.close(),
            flushChannelState: () => channelAdapters.flush(),
            disposeGateway: disposeWithKnowledge,
            telemetry,
            log: (message) => console.log(message),
        });
        bootstrap.commit();
        const shutdownAndExit = createShutdownAndExit(async () => {
            await withMainCleanup(() => stopReloads(), () => shutdown.stop());
        }, (exitCode) => process.exit(exitCode));
        process.on("uncaughtException", (error) => {
            telemetry.trackError(error, { module: "runtime", metadata: { source: "uncaughtException" } });
            void shutdownAndExit(1);
        });
        process.on("unhandledRejection", (reason) => {
            telemetry.trackError(reason, { module: "runtime", metadata: { source: "unhandledRejection" } });
            void shutdownAndExit(1);
        });
        process.on("SIGINT", () => {
            void shutdownAndExit(0);
        });
        process.on("SIGTERM", () => {
            void shutdownAndExit(0);
        });
        process.removeListener('SIGINT', abortKnowledgeStartup);
        process.removeListener('SIGTERM', abortKnowledgeStartup);
        await new Promise(() => undefined);
        return;
    }
    if (command === "gateway") {
        const sub = argv[1];
        if (sub === "setup") {
            const { runGatewaySetup } = await import("./commands/gatewaySetup.js");
            await runGatewaySetup(argv.slice(2));
            return;
        }
        console.error("Usage: pilotdeck gateway setup [feishu|weixin|wecom]");
        process.exitCode = 1;
        return;
    }
    if (command === "cron") {
        await handleCronCommand(argv.slice(1));
        return;
    }
    if (command === "update") {
        await handleUpdateCommand(argv.slice(1));
        return;
    }
    if (command === "skills") {
        await handleSkillsCommand(argv.slice(1));
        return;
    }
    if (command === "chat") {
        const { runChatSearchCli } = await import("./commands/chatSearch.js");
        await runChatSearchCli(argv.slice(1), createProjectSessionSearchPort());
        return;
    }
    if (command === "tui") {
        if (!process.stdin.isTTY) {
            console.error("pilotdeck tui requires an interactive terminal.");
            process.exitCode = 1;
            return;
        }
        const snapshot = loadPilotConfig({ projectRoot: process.cwd() });
        const gatewayPort = snapshot.config.gateway?.port ?? 18789;
        const probeUrl = `http://127.0.0.1:${gatewayPort}`;
        const fallbackGateway = createFallbackGateway();
        let localRoot;
        let cleanupFailed = false;
        try {
            await withMainCleanup(async () => {
                localRoot = createLocalGateway({ projectRoot: process.cwd() });
                await new TuiChannel({
                    projectKey: process.cwd(),
                    cwd: process.cwd(),
                    model: "PilotDeck",
                    probe: { url: probeUrl },
                }).start({ gateway: localRoot.gateway });
            }, async () => {
                try {
                    await localRoot?.dispose();
                }
                catch (error) {
                    cleanupFailed = true;
                    throw error;
                }
            });
        }
        catch (error) {
            if (cleanupFailed)
                throw error;
            logCaughtError("cli/pilotdeck.main:340", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            await new TuiChannel({
                projectKey: process.cwd(),
                cwd: process.cwd(),
                model: "PilotDeck",
                probe: { url: probeUrl },
            }).start({ gateway: fallbackGateway });
        }
        return;
    }
    const localRoot = createLocalGateway({ projectRoot: process.cwd() });
    await withMainCleanup(() => new CliChannel({ argv }).start({ gateway: localRoot.gateway }), () => localRoot.dispose());
}
async function withMainCleanup(operation, cleanup) {
    let failed = false;
    let primary;
    try {
        return await operation();
    }
    catch (error) {
        failed = true;
        primary = error;
        throw error;
    }
    finally {
        try {
            await cleanup();
        }
        catch (error) {
            if (failed)
                throw new AggregateError([primary, error], "PilotDeck operation and cleanup failed.", { cause: primary });
            throw error;
        }
    }
}
async function handleUpdateCommand(argv) {
    const { runUpdateProcess } = await import("../runtime/updateCommand.js");
    try {
        const result = await runUpdateProcess(argv, { output: chunk => process.stdout.write(chunk) });
        if (result.code !== 0 && result.code !== 2)
            process.exitCode = 1;
    }
    catch (error) {
        logCaughtError("cli/pilotdeck.handleUpdateCommand:360", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", {});
        process.exitCode = 1;
    }
}
async function handleCronCommand(argv) {
    const gateway = await connectRemoteGatewayIfAvailable();
    if (!gateway) {
        console.error("pilotdeck cron requires a running pilotdeck server.");
        process.exitCode = 1;
        return;
    }
    const command = argv[0];
    if (command === "list") {
        const result = await gateway.cronList({
            includeHistory: argv.includes("--history"),
            limit: readNumberFlag(argv, "--limit"),
        });
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    if (command === "create") {
        const message = readStringFlag(argv, "--message");
        const sessionKey = readStringFlag(argv, "--session");
        const once = readStringFlag(argv, "--once");
        const cron = readStringFlag(argv, "--cron");
        if (!message || !sessionKey || (!once && !cron)) {
            console.error("Usage: pilotdeck cron create --session <sessionKey> --message <text> (--once <iso> | --cron <expr>)");
            process.exitCode = 1;
            return;
        }
        const result = await gateway.cronCreate({
            message,
            sessionKey,
            channelKey: readStringFlag(argv, "--channel") ?? inferChannelKey(sessionKey),
            projectKey: readStringFlag(argv, "--project") ?? process.cwd(),
            schedule: once ? { type: "once", runAt: once } : { type: "cron", expression: cron },
            timezone: readStringFlag(argv, "--timezone"),
        });
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    if (command === "delete") {
        const taskId = argv[1] ?? readStringFlag(argv, "--task");
        if (!taskId) {
            console.error("Usage: pilotdeck cron delete <taskId> [--stop-running]");
            process.exitCode = 1;
            return;
        }
        const result = await gateway.cronDelete({ taskId, stopRunning: argv.includes("--stop-running") });
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    if (command === "stop") {
        const taskId = argv[1] ?? readStringFlag(argv, "--task");
        const runId = readStringFlag(argv, "--run");
        if (!taskId && !runId) {
            console.error("Usage: pilotdeck cron stop <taskId> or pilotdeck cron stop --run <runId>");
            process.exitCode = 1;
            return;
        }
        const result = await gateway.cronStop({ taskId, runId });
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    console.error("Usage: pilotdeck cron <list|create|delete|stop>");
    process.exitCode = 1;
}
async function handleSkillsCommand(argv) {
    const command = argv[0];
    if (command !== "migrate") {
        console.error("Usage: pilotdeck skills migrate [--execute] [--from cc,openclaw,hermes] [--source <dir>] [--overwrite|--rename]");
        process.exitCode = 1;
        return;
    }
    const from = parseSkillMigrationSources(readStringFlag(argv, "--from"));
    const conflictMode = argv.includes("--overwrite")
        ? "overwrite"
        : argv.includes("--rename")
            ? "rename"
            : "skip";
    const projectRoot = readStringFlag(argv, "--project") ?? process.cwd();
    const pilotHome = readStringFlag(argv, "--pilot-home") ?? resolvePilotHome(process.env);
    const report = await migrateSkillsToPilotDeck({
        pilotHome,
        projectRoot,
        include: from,
        customSources: readRepeatedStringFlag(argv, "--source"),
        execute: argv.includes("--execute"),
        conflictMode,
    });
    if (argv.includes("--json")) {
        console.log(JSON.stringify(report, null, 2));
        return;
    }
    printSkillMigrationReport(report);
    if (report.summary.error > 0) {
        process.exitCode = 1;
    }
}
function parseSkillMigrationSources(value) {
    if (!value)
        return undefined;
    const sources = [];
    for (const raw of value.split(",")) {
        const normalized = raw.trim().toLowerCase();
        if (!normalized)
            continue;
        if (normalized === "cc" || normalized === "claude" || normalized === "claude-code") {
            sources.push("claude-code");
        }
        else if (normalized === "openclaw") {
            sources.push("openclaw");
        }
        else if (normalized === "hermes") {
            sources.push("hermes");
        }
        else if (normalized === "all") {
            sources.push("claude-code", "openclaw", "hermes");
        }
        else {
            throw new Error(`Unknown skills source "${raw}". Use cc, openclaw, hermes, or all.`);
        }
    }
    return sources.length > 0 ? [...new Set(sources)] : undefined;
}
function printSkillMigrationReport(report) {
    const mode = report.mode === "execute" ? "EXECUTED" : "DRY RUN";
    console.log(`PilotDeck skills migration (${mode})`);
    console.log(`Target: ${report.targetRoot}`);
    console.log(`Summary: migrated=${report.summary.migrated} would_migrate=${report.summary.would_migrate} ` +
        `conflict=${report.summary.conflict} skipped=${report.summary.skipped} error=${report.summary.error}`);
    const actionable = report.items.filter((item) => item.status !== "skipped");
    if (actionable.length > 0) {
        console.log("");
        for (const item of actionable) {
            console.log(`${formatSkillMigrationStatus(item)} ${item.sourceLabel}: ${item.slug || "(n/a)"}`);
            console.log(`  ${item.sourcePath}`);
            if (item.destinationPath)
                console.log(`  -> ${item.destinationPath}`);
            if (item.reason)
                console.log(`  ${item.reason}`);
        }
    }
    if (report.mode === "dry-run") {
        console.log("");
        console.log("This was a dry run. Add --execute to copy skills.");
    }
}
function formatSkillMigrationStatus(item) {
    if (item.status === "migrated")
        return "+";
    if (item.status === "would_migrate")
        return "?";
    if (item.status === "conflict")
        return "!";
    if (item.status === "error")
        return "x";
    return "-";
}
function readPort(argv) {
    const index = argv.indexOf("--port");
    if (index === -1) {
        return undefined;
    }
    const value = argv[index + 1];
    const port = value ? Number.parseInt(value, 10) : Number.NaN;
    return Number.isFinite(port) ? port : undefined;
}
function readStringFlag(argv, flag) {
    const index = argv.indexOf(flag);
    if (index === -1) {
        return undefined;
    }
    const value = argv[index + 1];
    return value && !value.startsWith("--") ? value : undefined;
}
function readRepeatedStringFlag(argv, flag) {
    const values = [];
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] !== flag)
            continue;
        const value = argv[i + 1];
        if (value && !value.startsWith("--"))
            values.push(value);
    }
    return values;
}
function readNumberFlag(argv, flag) {
    const value = readStringFlag(argv, flag);
    if (!value) {
        return undefined;
    }
    const number = Number.parseInt(value, 10);
    return Number.isFinite(number) ? number : undefined;
}
function inferChannelKey(sessionKey) {
    const separator = sessionKey.indexOf(":");
    return separator > 0 ? sessionKey.slice(0, separator) : "cli";
}
function createFallbackGateway() {
    async function* errorStream(input) {
        yield {
            type: "error",
            code: "local_gateway_unavailable",
            message: `No PilotDeck server is available and local config could not start session ${input.sessionKey}.`,
            recoverable: false,
        };
    }
    return {
        submitTurn: errorStream,
        steerTurn: async () => ({ accepted: false, reason: "no_active_turn" }),
        cancelSteer: async () => ({ cancelled: false, reason: "no_active_turn" }),
        abortTurn: async () => undefined,
        listSessions: async () => ({ sessions: [] }),
        resumeSession: async (input) => input,
        newSession: async (input) => ({ sessionKey: `${input.channelKey}:project=${input.projectKey ?? process.cwd()}:s_local` }),
        closeSession: async () => undefined,
        replaceLastTurn: async () => {
            throw new Error("Message editing is unavailable while using the fallback gateway.");
        },
        finalizeLastTurnReplacement: async () => {
            throw new Error("Message editing is unavailable while using the fallback gateway.");
        },
        describeServer: async () => ({ mode: "in_process" }),
        cronCreate: async () => {
            throw new Error("Cron runtime is not configured.");
        },
        cronList: async () => {
            throw new Error("Cron runtime is not configured.");
        },
        cronUpdate: async () => {
            throw new Error("Cron runtime is not configured.");
        },
        cronDelete: async () => {
            throw new Error("Cron runtime is not configured.");
        },
        cronStop: async () => {
            throw new Error("Cron runtime is not configured.");
        },
        cronRunNow: async () => {
            throw new Error("Cron runtime is not configured.");
        },
        respondElicitation: async () => ({ delivered: false }),
        respondUserDialog: async () => ({ delivered: false }),
        permissionDecide: async () => ({ delivered: false }),
        grantSessionPermission: async () => ({ granted: false }),
        readSessionMessages: async () => {
            throw new Error("read_session_messages is not configured.");
        },
        readSubagentMessages: async () => {
            throw new Error("read_subagent_messages is not configured.");
        },
        forkSession: async () => {
            throw new Error("fork_session is not configured.");
        },
        listProjects: async () => ({ projects: [] }),
        describeProject: async (input) => ({
            projectKey: input.projectKey,
            name: input.projectKey,
            fullPath: input.projectKey,
            sessionCount: 0,
        }),
    };
}
main().catch((error) => {
    logCaughtError("cli/pilotdeck.callback:630", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", {});
    process.exitCode = 1;
});
