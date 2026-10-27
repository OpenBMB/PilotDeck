import { logCaughtError } from "../composition/catchLogging.js";
import { RuntimeObservation, type RuntimeObservationSink } from "../agent/runtime/observation/RuntimeObservation.js";
import { channelRegistration } from "../adapters/channel/protocol/registration.js";
import type { ChannelDeliveryResult } from "../adapters/channel/protocol/types.js";

import type { ChannelAdapter, ChannelHandle } from "../adapters/index.js";
import type { PublicHostProviderResolver } from "../composition/publicHostHttpTransport.js";
import type { PublicApprovalBridge } from "../composition/publicApprovalBridge.js";
import type { CronResultDelivery } from "../cron/index.js";
import { FeishuChannel } from "../adapters/index.js";
import { WeixinChannel } from "../adapters/index.js";
import { QQChannel } from "../adapters/index.js";
import type { Gateway, GatewayChannelKey } from "../gateway/index.js";
import { startGatewayServer, type GatewayServer } from "../gateway/index.js";
import { resolvePilotHome, type PilotConfig } from "../pilot/index.js";
import {
  createProjectSessionSearchPort,
  type ProjectSessionStorageProvider,
} from "../session/index.js";
import type { SessionSearchPort } from "../session/search/SessionSearchPort.js";
import {
  createChannelRuntimeStatusReporter,
  type ChannelRuntimeStatusReporter,
} from "../adapters/channel/protocol/ChannelRuntimeStatus.js";
import type {
  ChannelLifecyclePort,
  ChannelLifecycleReconcileInput,
  ChannelLifecycleReconcileResult,
} from "./ChannelLifecyclePort.js";

export type StartPilotDeckServerOptions = {
  gateway: Gateway;
  entityObservationSink?: RuntimeObservationSink;
  projectId?: string;
  publicHostCapabilities?: PublicHostProviderResolver;
  publicApprovals?: PublicApprovalBridge;
  port?: number;
  host?: string;
  allowRemoteHost?: boolean;
  token?: string;
  staticAssetsPath?: string;
  feishu?: FeishuChannel;
  weixin?: WeixinChannel;
  qq?: QQChannel;
  /**
   * Extra channels (e.g. telegram, discord, slack) loaded via
   * `loadEnabledChannels(config.adapters)`.
   */
  channels?: ChannelAdapter[];
  /**
   * Loaded pilotdeck.yaml config — passed into channel.start() so adapters can
   * read their own section (e.g. `adapters.feishu.appId/appSecret`).
   */
  config?: PilotConfig;
  pilotHome?: string;
  sessionSearch?: SessionSearchPort;
  /** Selected durable backend used when the search capability is not explicit. */
  storageProvider?: ProjectSessionStorageProvider;
};

export type PilotDeckServer = GatewayServer & ChannelLifecyclePort & {
  /**
   * Hot-start a channel adapter after server startup.
   * Stops any previously running instance of the same channelKey first.
   */
  deliverCronResult(delivery: CronResultDelivery): Promise<boolean>;
  deliverCronResultWithResult(delivery: CronResultDelivery): Promise<ChannelDeliveryResult>;
};

export async function startPilotDeckServer(options: StartPilotDeckServerOptions): Promise<PilotDeckServer> {
  const pilotHome = options.pilotHome ?? resolvePilotHome(process.env);
  const sessionSearch = options.sessionSearch ?? createProjectSessionSearchPort({
    storageProvider: options.storageProvider,
  });
  const consoleLogger = {
    info: (msg: string) => console.log(msg),
    warn: (msg: string) => console.warn(msg),
    error: (msg: string) => console.error(msg),
  };
  const reportChannelStatus = createSafeChannelStatusReporter(
    createChannelRuntimeStatusReporter(pilotHome),
    consoleLogger,
  );
  const baseDeps = {
    gateway: options.gateway,
    config: options.config,
    logger: consoleLogger,
    reportChannelStatus,
    sessionSearch,
    pilotHome,
  };

  const runningHandles = new Map<string, ChannelHandle>();
  const runningChannels = new Map<string, ChannelAdapter>();
  const channelStarts = new Map<string, Promise<void>>();
  const channelOperations = new Map<string, Promise<void>>();
  const pendingChannelOperations = new Set<Promise<unknown>>();
  let activeFeishu: FeishuChannel | undefined = options.feishu;
  let closing = false;
  let closePromise: Promise<void> | undefined;
  const deliveries = new Set<Promise<ChannelDeliveryResult>>();
  const channelDeliveries = new Map<ChannelAdapter, Set<Promise<ChannelDeliveryResult>>>();
  const observe = (type: string, id: string, action: string, phase: "started" | "confirmed" | "failed" | "result_unknown") => {
    new RuntimeObservation({ projectId: options.projectId, sessionId: "$project", operationId: id }, options.entityObservationSink)
      .record("lifecycle", type, { entityChange: { entity: { type, id, owner: "pilotdeckServer", scope: "project" }, action, phase } });
  };

  async function startAndTrack(ch: ChannelAdapter): Promise<void> {
    channelRegistration(ch);
    if (closing) {
      throw Object.assign(new Error("channel server is closing"), { code: "CHANNEL_SERVER_CLOSING" });
    }
    reportChannelStatus(ch.channelKey, {
      state: "starting",
      message: `${ch.channelKey}: starting in background`,
    });
    observe("channel", ch.channelKey, "start", "started");
    let handle: ChannelHandle;
    try { handle = await ch.start(baseDeps); }
    catch (error) {
      observe("channel", ch.channelKey, "start", "result_unknown");
      throw error;
    }
    if (handle.readiness?.state === "failed") {
      runningHandles.set(ch.channelKey, handle);
      runningChannels.set(ch.channelKey, ch);
      await stopRunningChannel(ch.channelKey, "startup-failed");
      observe("channel", ch.channelKey, "start", "failed");
      throw Object.assign(new Error(handle.readiness.reason ?? `${ch.channelKey}: startup failed`), { code: "CHANNEL_NOT_READY" });
    }
    if (closing) {
      runningHandles.set(ch.channelKey, handle);
      runningChannels.set(ch.channelKey, ch);
      await stopRunningChannel(ch.channelKey, "server-shutdown");
      reportChannelStatus(ch.channelKey, {
        state: "stopped",
        message: `${ch.channelKey}: startup completed after server shutdown`,
      });
      throw Object.assign(new Error("channel server is closing"), { code: "CHANNEL_SERVER_CLOSING" });
    }
    runningHandles.set(ch.channelKey, handle);
    runningChannels.set(ch.channelKey, ch);
    observe("channel", ch.channelKey, "start", "confirmed");
    if (isFeishuChannel(ch)) {
      activeFeishu = ch;
    }
    reportChannelStatus(ch.channelKey, {
      state: handle.readiness?.state === "waiting_for_login" ? "waiting_for_login"
        : handle.readiness?.state === "starting" ? "starting" : "connected",
      message: handle.readiness?.reason ?? `${ch.channelKey}: started`,
    });
  }

  async function stopRunningChannel(channelKey: GatewayChannelKey, reason: string): Promise<boolean> {
    const handle = runningHandles.get(channelKey);
    if (!handle) return false;
    const channel = runningChannels.get(channelKey);
    // Claim the exact handle before awaiting its shutdown so a concurrent
    // server close cannot stop it twice.
    runningHandles.delete(channelKey);
    runningChannels.delete(channelKey);
    observe("channel", channelKey, "stop", "started");
    try {
      if (channel) await Promise.all(channelDeliveries.get(channel) ?? []);
      await handle.stop(reason);
    } catch (error) {
      observe("channel", channelKey, "stop", "result_unknown");
      logCaughtError("cli/pilotdeckServer.startPilotDeckServer.stopRunningChannel:131", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
      if (!runningHandles.has(channelKey) && channel) {
        runningHandles.set(channelKey, handle);
        runningChannels.set(channelKey, channel);
      }
      const message = error instanceof Error ? error.message : String(error);
      reportChannelStatus(channelKey, {
        state: "failed",
        message: `${channelKey}: stop failed`,
        error: message,
      });
      throw error;
    }
    observe("channel", channelKey, "stop", "confirmed");
    if (reason !== "hot-reload" && activeFeishu === channel) {
      activeFeishu = undefined;
    }
    reportChannelStatus(channelKey, {
      state: "stopped",
      message: `${channelKey}: stopped (${reason})`,
    });
    return true;
  }

  async function replaceChannel(channel: ChannelAdapter): Promise<void> {
    if (closing) {
      throw new Error("channel server is closing");
    }
    const previousHandle = runningHandles.get(channel.channelKey);
    const previousChannel = runningChannels.get(channel.channelKey);
    if (previousHandle && previousChannel) {
      await stopRunningChannel(channel.channelKey, "hot-reload");
    }
    try {
      await startAndTrack(channel);
    } catch (error) {
      logCaughtError("cli/pilotdeckServer.startPilotDeckServer.replaceChannel:165", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
      const message = error instanceof Error ? error.message : String(error);
      reportChannelStatus(channel.channelKey, {
        state: "failed",
        message: `${channel.channelKey}: startup failed`,
        error: message,
      });
      if (previousChannel && !runningHandles.has(channel.channelKey)) {
        try {
          await startAndTrack(previousChannel);

        } catch (restoreError) {
          logCaughtError("cli/pilotdeckServer.startPilotDeckServer.replaceChannel:176", restoreError, () => restoreError instanceof Error && (restoreError.name === "AbortError" || restoreError.name === "SidecarAbortError") ? "debug" : "warn", {});
          const restoreMessage = restoreError instanceof Error ? restoreError.message : String(restoreError);
          reportChannelStatus(channel.channelKey, {
            state: "failed",
            message: `${channel.channelKey}: rollback failed`,
            error: restoreMessage,
          });
          throw new AggregateError([error, restoreError], `channel ${channel.channelKey} replacement and rollback failed`);
        }
      }
      throw error;
    }
  }

  function enqueueChannelOperation<T>(channelKey: GatewayChannelKey, operation: () => Promise<T>): Promise<T> {
    const previous = channelOperations.get(channelKey) ?? Promise.resolve();
    const current = previous.then(operation, (error: unknown) => {
      logCaughtError("cli.channel.previousOperation", error, "debug");
      return operation();
    });
    pendingChannelOperations.add(current);
    const settled = current.then(
      () => undefined,
      (caughtError: unknown) => { logCaughtError("cli/pilotdeckServer.startPilotDeckServer.enqueueChannelOperation.settled:197", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return undefined; },
    );
    channelOperations.set(channelKey, settled);
    void settled.finally(() => {
      pendingChannelOperations.delete(current);
      if (channelOperations.get(channelKey) === settled) {
        channelOperations.delete(channelKey);
      }
    });
    return current;
  }

  async function reconcileChannels(input: ChannelLifecycleReconcileInput): Promise<ChannelLifecycleReconcileResult> {
    if (closing) {
      throw new Error("channel server is closing");
    }
    const desired = new Map<GatewayChannelKey, ChannelAdapter>();
    for (const channel of input.channels) {
      if (desired.has(channel.channelKey)) {
        throw new Error(`duplicate channel adapter in reconciliation: ${channel.channelKey}`);
      }
      desired.set(channel.channelKey, channel);
    }

    const managed = new Set(input.managedChannelKeys);
    const stopped: GatewayChannelKey[] = [];
    for (const channelKey of managed) {
      if (desired.has(channelKey)) continue;
      const didStop = await enqueueChannelOperation(channelKey, () => stopRunningChannel(channelKey, "config-disabled"));
      if (didStop) stopped.push(channelKey);
    }

    const started: GatewayChannelKey[] = [];
    for (const channel of desired.values()) {
      await enqueueChannelOperation(channel.channelKey, () => replaceChannel(channel));
      started.push(channel.channelKey);
    }
    return { started, stopped };
  }

  function closeServer(): Promise<void> {
    if (closePromise) return closePromise;
    closing = true;
    activeFeishu = undefined;
    closePromise = (async () => {
      const operationResults = await Promise.allSettled([...pendingChannelOperations, ...channelStarts.values(), ...deliveries]);
      const stopResults = await Promise.allSettled(
        [...runningHandles.keys()].map((channelKey) => stopRunningChannel(channelKey as GatewayChannelKey, "server-shutdown")),
      ).then((results) => { for (const result of results) if (result.status === "rejected") logCaughtError("cli/pilotdeckServer.ts.settle:247", result.reason); return results; });
      let closeFailed = false;
      let closeError: unknown;
      try {
        await closeGatewayServer();
      } catch (error) {
        closeFailed = true;
        logCaughtError("cli/pilotdeckServer.startPilotDeckServer.closeServer:245", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
        closeError = error;
      }
      const stopErrors = [...operationResults, ...stopResults]
        .filter((result): result is PromiseRejectedResult => result.status === "rejected")
        .map((result) => result.reason);
      const failures = stopErrors.filter(error => !(error instanceof Error
        && (error as Error & { code?: string }).code === "CHANNEL_SERVER_CLOSING"));
      if (closeFailed || failures.length > 0) {
        throw new AggregateError(
          [...failures, ...(closeFailed ? [closeError] : [])],
          "PilotDeck server shutdown failed",
        );
      }
    })();
    return closePromise;
  }

  const gwServer = await startGatewayServer({
    publicHostCapabilities: options.publicHostCapabilities,
    publicApprovals: options.publicApprovals,
    gateway: options.gateway,
    port: options.port,
    host: options.host,
    allowRemoteHost: options.allowRemoteHost,
    token: options.token,
    staticAssetsPath: options.staticAssetsPath,
    feishuWebhook: (request, response, body) =>
      activeFeishu?.handleWebhook(request, response, body) ?? false,
  });
  const closeGatewayServer = gwServer.close.bind(gwServer);

  function startChannelInBackground(channel: ChannelAdapter): void {
    const start = enqueueChannelOperation(channel.channelKey, () => replaceChannel(channel))
      .then(() => consoleLogger.info(`[adapters] channel ${channel.channelKey} startup task completed`))
      .catch((e: unknown) => {
        logCaughtError("cli/pilotdeckServer.startPilotDeckServer.startChannelInBackground.start:276", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {});
        const message = e instanceof Error ? e.message : String(e);

      })
      .finally(() => {
        channelStarts.delete(channel.channelKey);
    });
    channelStarts.set(channel.channelKey, start);
  }

  const startupChannels = [
    ...(options.feishu ? [options.feishu] : []),
    ...(options.weixin ? [options.weixin] : []),
    ...(options.qq ? [options.qq] : []),
    ...(options.channels ?? []),
  ];
  for (const channel of startupChannels) {
    startChannelInBackground(channel);
  }

  function deliverWithResult(delivery: CronResultDelivery): Promise<ChannelDeliveryResult> {
    if (closing) return Promise.resolve({ outcome: "failed", reason: "channel server is closing" });
    const channel = runningChannels.get(delivery.originChannelKey ?? delivery.channelKey);
    if (!channel) return Promise.resolve({ outcome: "unsupported", reason: "No active channel owns this delivery." });
    const id = `${delivery.runId}:${delivery.taskId}`;
    const operation = (async (): Promise<ChannelDeliveryResult> => {
      observe("channel.delivery", id, "send", "started");
      let result: ChannelDeliveryResult;
      try {
        result = channel.deliverCronResultWithResult ? await channel.deliverCronResultWithResult(delivery)
          : !channel.deliverCronResult ? { outcome: "unsupported", reason: "Channel has no cron delivery port." }
          : await channel.deliverCronResult(delivery) ? { outcome: "accepted", reason: "Legacy boolean confirms local acceptance only." }
          : { outcome: "result_unknown", reason: "Legacy false does not distinguish rejection from uncertain send." };
      } catch (error) {
        logCaughtError("channel.delivery", error);
        result = { outcome: "result_unknown", reason: "Admitted channel delivery failed without a platform receipt." };
      }
      observe("channel.delivery", id, "send", result.outcome === "accepted" || result.outcome === "delivered" ? "confirmed"
        : result.outcome === "result_unknown" ? "result_unknown" : "failed");
      return result;
    })();
    deliveries.add(operation);
    const admitted = channelDeliveries.get(channel) ?? new Set<Promise<ChannelDeliveryResult>>();
    channelDeliveries.set(channel, admitted);
    admitted.add(operation);
    void operation.finally(() => {
      deliveries.delete(operation);
      admitted.delete(operation);
      if (!admitted.size) channelDeliveries.delete(channel);
    });
    return operation;
  }

  return Object.assign(gwServer, {
    close: closeServer,
    hotStartChannel(channel: ChannelAdapter) {
      if (closing) return Promise.reject(new Error("channel server is closing"));
      return enqueueChannelOperation(channel.channelKey, () => replaceChannel(channel));
    },
    reconcileChannels,
    deliverCronResultWithResult: deliverWithResult,
    async deliverCronResult(delivery: CronResultDelivery) {
      const result = await deliverWithResult(delivery);
      return result.outcome === "accepted" || result.outcome === "delivered";
    },
  });
}

function isFeishuChannel(channel: ChannelAdapter): channel is FeishuChannel {
  return channel.channelKey === "feishu" && typeof (channel as Partial<FeishuChannel>).handleWebhook === "function";
}

function createSafeChannelStatusReporter(
  reporter: ChannelRuntimeStatusReporter,
  logger: { warn(message: string): void },
): ChannelRuntimeStatusReporter {
  return (channelKey, update) => {
    try {
      reporter(channelKey, update);
    } catch (error) {
      logCaughtError("cli/pilotdeckServer.createSafeChannelStatusReporter:324", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, logger);

    }
  };
}
