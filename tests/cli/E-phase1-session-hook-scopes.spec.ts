import assert from "node:assert/strict";
import test from "node:test";
import { HostedHookServer } from "../../packages/sdk/src/hook-server.js";
import type { PilotDeckHookInput } from "../../packages/sdk/src/types.js";
import { SessionInteractionBundle, type GatewaySessionInteractionFacade } from "../../src/cli/SessionInteractionBundle.js";
import { resolveInteractionProfile, createNativeInteractionReconnectPort } from "../../src/interaction/index.js";
import { GatewayPermissionBus } from "../../src/gateway/permission/GatewayPermissionBus.js";
import { GatewayElicitationBus } from "../../src/gateway/elicitation/GatewayElicitationBus.js";

test("session ConfigChange, FileChanged, registered events and elicitation use independent real SDK HTTP owners and drain", async () => {
  const received: Array<{ scope: string; input: PilotDeckHookInput }> = [];
  const sessions: Array<{ bundle: SessionInteractionBundle; close: () => Promise<void>; config: () => void; registered: () => void; pending: Promise<void>[] }> = [];
  try {
    for (const scope of ["one", "two"]) {
      const callback = (input: PilotDeckHookInput) => { received.push({ scope, input }); return {}; };
      const server = new HostedHookServer({ ConfigChange: [{ hooks: [callback] }], FileChanged: [{ hooks: [callback] }],
        InstructionsLoaded: [{ hooks: [callback] }], Elicitation: [{ hooks: [callback] }] });
      const endpoint = await server.start();
      const reconnect = createNativeInteractionReconnectPort();
      const elicitationBus = new GatewayElicitationBus(reconnect);
      let configHandler: ((payload: { changedPaths: string[]; changeClasses: string[] }) => void) | undefined;
      let sessionHandler: Parameters<NonNullable<GatewaySessionInteractionFacade["registerSessionHookHandler"]>>[0] | undefined;
      const pending: Promise<void>[] = [];
      const facade: GatewaySessionInteractionFacade = {
        permissionBus: new GatewayPermissionBus(reconnect), elicitationBus, interactionReconnect: reconnect,
        emit(event) {
          if (event.type === "elicitation_request") elicitationBus.consume(scope, event.requestId)?.resolve({ type: "answered", answers: { q: "yes" } });
          return true;
        },
        registerConfigChangeHandler(handler) { configHandler = handler; return () => { configHandler = undefined; }; },
        registerSessionHookHandler(handler) { sessionHandler = handler; return () => { sessionHandler = undefined; }; },
      };
      const bundle = new SessionInteractionBundle({ sessionKey: scope, projectRoot: process.cwd(),
        profile: resolveInteractionProfile("interactive"), canPrompt: true, permissionRules: [], hookSettings: {}, sdkHooks: endpoint, gateway: facade,
        shell: { async execute() { return { exitCode: 0, stdout: "", stderr: "", timedOut: false, durationMs: 0 }; } },
      });
      let dispose!: () => void | Promise<void>;
      bundle.attach({ own(value) { dispose = value; } });
      sessions.push({ bundle, pending, config: () => configHandler!({ changedPaths: ["settings.json"], changeClasses: ["hooks"] }),
        registered: () => sessionHandler!("InstructionsLoaded", { source: "scope-fixture" }),
        close: async () => {
          await dispose();
          assert.equal(configHandler, undefined); assert.equal(sessionHandler, undefined);
          await server.close();
        },
      });
    }
    for (const session of sessions) {
      session.config(); session.registered();
      session.pending.push(Promise.resolve(session.bundle.fileUpdateNotifier!.didSave!({ relativePath: "a.txt", absolutePath: "/workspace/a.txt", root: "/workspace",
        previousContent: null, content: "text" })));
      await session.bundle.elicitation!.askUser({ toolCallId: "q", toolName: "ask_user_question", questions: [{ question: "q", header: "q", options: [{ label: "yes", description: "yes" }] }] });
    }
    for (const session of sessions) { await Promise.all(session.pending); await session.close(); }
    for (const scope of ["one", "two"]) {
      const rows = received.filter(row => row.scope === scope);
      assert.deepEqual(rows.map(row => row.input.hook_event_name).sort(), ["ConfigChange", "Elicitation", "FileChanged", "InstructionsLoaded"]);
      assert.ok(rows.every(row => row.input.session_id === scope));
      assert.ok(rows.every(row => !("execution" in row.input) && !("runId" in row.input)), "out-of-turn events do not borrow the most recent turn identity");
    }
  } finally { for (const session of sessions) await session.close(); }
});
