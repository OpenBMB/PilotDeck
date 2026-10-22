import assert from "node:assert/strict";
import test from "node:test";

import { AgentRuntimeScope } from "../../src/agent/scope/AgentRuntimeScope.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { GatewayElicitationBus } from "../../src/gateway/elicitation/GatewayElicitationBus.js";
import { GatewayPermissionBus } from "../../src/gateway/permission/GatewayPermissionBus.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import {
  createNativeInteractionReconnectPort,
  resolveInteractionProfile,
} from "../../src/interaction/index.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { ToolRegistry, type ShellPort } from "../../src/tool/index.js";
import {
  SessionInteractionBundle,
  type GatewaySessionInteractionFacade,
  type SessionInteractionBundleOptions,
} from "../../src/cli/SessionInteractionBundle.js";

const shell: ShellPort = {
  async execute() {
    return { exitCode: 0, stdout: "", stderr: "", timedOut: false, durationMs: 0 };
  },
};

const question = {
  toolCallId: "call-question",
  toolName: "ask_user_question",
  questions: [{ question: "Proceed?", header: "Confirm", options: [{ label: "yes", description: "Yes" }] }],
};

test("interactive composition uses Gateway providers and the scope-owned callback", async () => {
  const gateway = createGatewayFacade((event, facade) => {
    if (event.type === "permission_request") {
      facade.permissionBus.consume("session-interactive", event.requestId)?.resolve({
        requestId: event.requestId,
        decision: "allow",
      });
    }
    return true;
  });
  const bundle = createBundle({ profile: "interactive", gateway: gateway.facade });
  const effects: Array<() => void | Promise<void>> = [];

  bundle.attach({
    own(dispose) {
      effects.push(dispose);
    },
  });

  assert.equal(bundle.interactionReconnect, gateway.facade.interactionReconnect);
  assert.equal(bundle.ownedElicitation, true);
  const pendingAnswer = bundle.elicitation!.askUser(question);
  const questionEvent = gateway.events.find((event) => event.type === "elicitation_request");
  assert.ok(questionEvent && questionEvent.type === "elicitation_request");
  gateway.elicitationBus.consume("session-interactive", questionEvent.requestId)?.resolve({
    type: "answered",
    answers: { "Proceed?": "yes" },
  });
  assert.deepEqual(await pendingAnswer, { type: "answered", answers: { "Proceed?": "yes" } });

  const decision = await bundle.permission.decide(
    { name: "write_file", isReadOnly: () => false } as never,
    {},
    { permissionContext: permissionContext(true) } as never,
    "call-permission",
  );
  assert.equal(decision.type, "ask");
  await bundle.lifecycle.dispatch({
    event: "PermissionRequest",
    baseInput: { sessionId: "session-interactive", transcriptPath: "", cwd: "/workspace" },
    payload: { toolName: "write_file", toolCallId: "call-permission", toolInput: { path: "a.txt" } },
    matchQuery: "PermissionRequest",
  });
  assert.equal(gateway.events.filter((event) => event.type === "permission_request").length, 1);
  assert.equal(gateway.permissionBus.pendingCount("session-interactive"), 0);

  await effects[0]!();
});

test("headless and disabled profiles keep deterministic and fail-closed behavior", async () => {
  const headless = createBundle({ profile: "headless" });
  assert.equal(headless.interactionReconnect, undefined);
  assert.equal(headless.ownedElicitation, true);
  assert.deepEqual(await headless.elicitation!.askUser(question), {
    type: "answered",
    answers: { "Proceed?": "yes" },
  });
  assert.deepEqual(await headless.permission.decide(
    { name: "write_file", isReadOnly: () => false } as never,
    {},
    { permissionContext: permissionContext(true) } as never,
    "headless-permission",
  ), {
    type: "deny",
    reason: { type: "runtime", message: "No interaction answerer is available." },
    message: "No interaction answerer is available.",
  });

  const disabled = createBundle({ profile: "disabled", canPrompt: false });
  assert.equal(disabled.elicitation, undefined);
  assert.equal(disabled.ownedElicitation, false);
  assert.equal(disabled.interactionReconnect, undefined);
  assert.deepEqual(await disabled.permission.decide(
    { name: "write_file", isReadOnly: () => false } as never,
    {},
    { permissionContext: permissionContext(false) } as never,
    "disabled-permission",
  ), {
    type: "deny",
    reason: { type: "runtime", message: "Permission prompt denied because prompts are disabled for this session." },
    message: "Permission prompt denied because prompts are disabled for this session.",
  });
});

test("interactive profile without a Gateway is fail-closed and does not create a pending owner", async () => {
  const bundle = createBundle({ profile: "interactive" });

  assert.equal(bundle.elicitation, undefined);
  assert.equal(bundle.interactionReconnect, undefined);
  assert.deepEqual(await bundle.permission.decide(
    { name: "write_file", isReadOnly: () => false } as never,
    {},
    { permissionContext: permissionContext(true) } as never,
    "missing-gateway-permission",
  ), {
    type: "deny",
    reason: { type: "runtime", message: "No interaction answerer is available." },
    message: "No interaction answerer is available.",
  });
});

test("failed scope attachment rolls the permission callback back", async () => {
  const gateway = createGatewayFacade(() => true);
  const bundle = createBundle({ profile: "interactive", gateway: gateway.facade });

  assert.throws(() => bundle.attach({
    own() {
      throw new Error("scope already closed");
    },
  }), /scope already closed/);
  await assert.rejects(bundle.lifecycle.dispatch({
    event: "PermissionRequest",
    baseInput: { sessionId: "session-interactive", transcriptPath: "", cwd: "/workspace" },
    payload: { toolName: "write_file", toolCallId: "call-rollback", toolInput: { path: "a.txt" } },
    matchQuery: "PermissionRequest",
  }), /draining|disposed/);
  assert.equal(gateway.events.length, 0);
  assert.equal(gateway.permissionBus.pendingCount("session-interactive"), 0);
});

test("scope disposal releases callback registration and the owned Gateway channel", async () => {
  const gateway = createGatewayFacade(() => true);
  const bundle = createBundle({ profile: "interactive", gateway: gateway.facade });
  const scope = AgentRuntimeScope.createRoot({
    router: {} as AgentRouterRuntime,
    permission: bundle.permission,
    interactionPolicy: bundle.policy,
    interactionDeadlinePolicy: bundle.deadlinePolicy,
    interactionReconnect: bundle.interactionReconnect,
    toolRegistry: new ToolRegistry(),
    toolScheduler: {} as never,
    lifecycle: bundle.lifecycle,
    elicitation: bundle.elicitation,
  }, {
    ownedLifecycle: true,
    ownedElicitation: bundle.ownedElicitation,
  });
  bundle.attach(scope);

  await scope.dispose();
  await assert.rejects(bundle.elicitation!.askUser(question), /disposed/);
  await assert.rejects(bundle.lifecycle.dispatch({
    event: "PermissionRequest",
    baseInput: { sessionId: "session-interactive", transcriptPath: "", cwd: "/workspace" },
    payload: { toolName: "write_file", toolCallId: "call-disposed", toolInput: { path: "a.txt" } },
    matchQuery: "PermissionRequest",
  }), /disposed/);
  assert.equal(gateway.events.length, 0);
});

test("E-08 composition keeps shared observers until every hook runtime drains", async () => {
  const gateway = createGatewayFacade(() => true);
  const started = new Set<string>();
  const releases = new Map<string, () => void>();
  let allStarted!: () => void;
  const ready = new Promise<void>((resolve) => { allStarted = resolve; });
  let configHandler: ((payload: { changedPaths: string[]; changeClasses: string[] }) => void) | undefined;
  const facade: GatewaySessionInteractionFacade = {
    ...gateway.facade,
    registerConfigChangeHandler(handler) {
      configHandler = handler;
      return () => { configHandler = undefined; };
    },
  };
  const bundle = createBundle({
    profile: "headless", gateway: facade,
    sdkHooks: { url: "http://hooks.test", events: { PreToolUse: [{}], ConfigChange: [{}], FileChanged: [{}] } },
    networkFetch: async (url) => {
      const event = new URL(String(url)).searchParams.get("event")!;
      await new Promise<void>((resolve) => {
        releases.set(event, resolve);
        started.add(event);
        if (started.size === 3) allStarted();
      });
      return new Response("{}");
    },
  });
  const effects: Array<() => void | Promise<void>> = [];
  bundle.attach({ own(dispose) { effects.push(dispose); } });
  assert.deepEqual(bundle.moduleAssemblyRecords.filter(record => record.instanceId.startsWith("session-hooks:"))
    .map((record) => record.instanceId), [
    "session-hooks:event-bus", "session-hooks:main", "session-hooks:config-change", "session-hooks:file-changed",
  ]);
  assert.ok(bundle.moduleAssemblyRecords.every((record) => record.scope.id === "session-interactive"));
  assert.equal(Object.isFrozen(bundle.moduleAssemblyRecords[0]!.lifecycle), true);
  const events: string[] = [];
  const observer = bundle.lifecycle.subscribeHookExecutionEvents((event) => events.push(`${event.hookEvent}:${event.type}`));
  const main = bundle.lifecycle.dispatch({
    event: "PreToolUse", baseInput: { sessionId: "session-interactive", cwd: "/workspace", transcriptPath: "" },
    payload: {},
  });
  configHandler!({ changedPaths: ["settings.json"], changeClasses: ["hooks"] });
  const file = bundle.fileUpdateNotifier!.didSave!({
    relativePath: "a.txt", absolutePath: "/workspace/a.txt", root: "/workspace",
    previousContent: null, content: "text",
  });
  await ready;
  let disposed = false;
  const disposal = Promise.all(effects.reverse().map((dispose) => dispose())).then(() => { disposed = true; });
  releases.get("PreToolUse")!();
  await main;
  assert.equal(disposed, false);
  releases.get("ConfigChange")!();
  releases.get("FileChanged")!();
  await file;
  await disposal;
  assert.equal(configHandler, undefined);
  assert.equal(observer.active, false);
  assert.deepEqual(events.filter((event) => event.endsWith(":response")).sort(), [
    "ConfigChange:response", "FileChanged:response", "PreToolUse:response",
  ]);
});

test("E-08 failed attachment rolls back the shared bus and all hook runtimes", async () => {
  const gateway = createGatewayFacade(() => true);
  let removed = 0;
  const bundle = createBundle({
    profile: "headless", gateway: {
      ...gateway.facade,
      registerConfigChangeHandler: () => () => { removed += 1; },
    },
    sdkHooks: { url: "http://hooks.test", events: { ConfigChange: [{}], FileChanged: [{}] } },
  });
  const observer = bundle.lifecycle.subscribeHookExecutionEvents(() => {});
  assert.throws(() => bundle.attach({ own() { throw new Error("scope closed"); } }), /scope closed/);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(removed, 1);
  assert.equal(observer.active, false);
  await assert.rejects(bundle.lifecycle.dispatch({
    event: "PreToolUse", baseInput: { sessionId: "session-interactive", cwd: "/workspace", transcriptPath: "" },
    payload: {},
  }), /disposed/);
});

function createBundle(input: {
  profile: "interactive" | "headless" | "disabled";
  canPrompt?: boolean;
  gateway?: GatewaySessionInteractionFacade;
  sdkHooks?: SessionInteractionBundleOptions["sdkHooks"];
  networkFetch?: typeof fetch;
}): SessionInteractionBundle {
  const profile = resolveInteractionProfile(input.profile);
  return new SessionInteractionBundle({
    sessionKey: "session-interactive",
    profile,
    canPrompt: input.canPrompt ?? profile.canPrompt,
    permissionRules: [],
    hookSettings: {},
    shell,
    projectRoot: "/workspace",
    gateway: input.gateway,
    sdkHooks: input.sdkHooks,
    networkFetch: input.networkFetch,
  });
}

function permissionContext(canPrompt: boolean) {
  return createDefaultPermissionContext({
    cwd: "/workspace",
    canPrompt,
    rules: { allow: [], deny: [], ask: [] },
  });
}

function createGatewayFacade(
  emit: (event: GatewayEvent, facade: GatewaySessionInteractionFacade) => boolean,
): {
  facade: GatewaySessionInteractionFacade;
  events: GatewayEvent[];
  permissionBus: GatewayPermissionBus;
  elicitationBus: GatewayElicitationBus;
} {
  const reconnect = createNativeInteractionReconnectPort();
  const permissionBus = new GatewayPermissionBus(reconnect);
  const elicitationBus = new GatewayElicitationBus(reconnect);
  const events: GatewayEvent[] = [];
  let facade!: GatewaySessionInteractionFacade;
  facade = {
    permissionBus,
    elicitationBus,
    interactionReconnect: reconnect,
    emit(event) {
      events.push(event);
      return emit(event, facade);
    },
  };
  return { facade, events, permissionBus, elicitationBus };
}
