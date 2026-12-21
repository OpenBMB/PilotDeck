import type { Gateway, GatewayEvent } from "../protocol/types.js";
import { randomUUID } from "node:crypto";
import type { WsHelloFrame, WsRequestFrame } from "../protocol/frames.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../protocol/version.js";
import { TextWebSocketConnection } from "./websocket.js";
import { SkillManagerError, SkillValidationError } from "../../extension/skills/index.js";
import { DialogGatewayError } from "../dialog/errors.js";

export type GatewayWsConnectionOptions = {
  gateway: Gateway;
  token: string;
  serverVersion: string;
};

export class GatewayWsConnection {
  private authed = false;
  private closed = false;
  private readonly inFlightRequests = new Map<string, { controller: AbortController; done: Promise<void> }>();

  constructor(
    private readonly ws: TextWebSocketConnection,
    private readonly options: GatewayWsConnectionOptions,
  ) {
    ws.onMessage((message) => void this.handleMessage(message));
    ws.onClose(() => this.abortInFlightTurns());
  }

  private abortInFlightTurns(): void {
    this.closed = true;
    for (const turn of this.inFlightRequests.values()) turn.controller.abort("transport_closed");
    this.inFlightRequests.clear();
  }

  sendNotification(name: string, payload?: unknown): void {
    if (!this.authed) return;
    this.ws.sendText(JSON.stringify({ type: "notification", name, payload }));
  }

  onClose(callback: () => void): void {
    this.ws.onClose(callback);
  }

  private async handleMessage(message: string): Promise<void> {
    if (this.closed) return;
    let frame: unknown;
    try {
      frame = JSON.parse(message);
    } catch {
      this.ws.close(4002, "invalid_json");
      return;
    }

    if (!this.authed) {
      await this.handleHello(frame);
      return;
    }

    if (!isRequestFrame(frame)) {
      this.ws.close(4002, "invalid_frame");
      return;
    }
    await this.handleRequest(frame);
  }

  private async handleHello(frame: unknown): Promise<void> {
    if (!isHelloFrame(frame)) {
      this.ws.close(4001, "hello_required");
      return;
    }
    if (frame.protocolVersion !== PILOTDECK_GATEWAY_PROTOCOL_VERSION) {
      this.ws.close(4001, "protocol_mismatch");
      return;
    }
    if (frame.token !== this.options.token) {
      this.ws.close(4003, "auth_failed");
      return;
    }
    this.authed = true;
    this.ws.sendText(
      JSON.stringify({
        type: "hello_ok",
        protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
        serverVersion: this.options.serverVersion,
        serverInfo: await this.options.gateway.describeServer(),
      }),
    );
  }

  private async handleRequest(frame: WsRequestFrame): Promise<void> {
    try {
      if (frame.method === "submit_turn") {
        const params = frame.params as Parameters<Gateway["submitTurn"]>[0];
        const runId = params?.runId ?? randomUUID();
        // Keep every request's identity: a busy duplicate must not release the
        // original request, and disconnect must never abort a later run.
        if (this.inFlightRequests.has(frame.id)) throw new Error("A stream with this request id is already active.");
        const controller = new AbortController();
        let resolveDone!: () => void;
        const done = new Promise<void>(resolve => { resolveDone = resolve; });
        this.inFlightRequests.set(frame.id, { controller, done });
        let seq = 0;
        let lastCompleted: GatewayEvent | undefined;
        try {
          for await (const event of this.options.gateway.submitTurn({ ...params, runId }, { signal: controller.signal })) {
            if (event.type === "turn_completed") {
              lastCompleted = event;
            }
            this.ws.sendText(JSON.stringify({ type: "event", id: frame.id, seq: seq++, final: false, event }));
          }
        } finally {
          this.inFlightRequests.delete(frame.id);
          resolveDone();
        }
        const usage = lastCompleted?.type === "turn_completed" ? lastCompleted.usage : {};
        const finishReason = lastCompleted?.type === "turn_completed" ? lastCompleted.finishReason : "completed";
        this.ws.sendText(
          JSON.stringify({
            type: "event",
            id: frame.id,
            seq,
            final: true,
            event: lastCompleted ?? { type: "turn_completed", usage, finishReason },
          }),
        );
        return;
      }

      const result = await this.dispatchRequest(frame);
      this.ws.sendText(JSON.stringify({ type: "response", id: frame.id, ok: true, result }));
    } catch (error) {
      // SkillManagerError carries a structured `code` we want to round-
      // trip to the client (so the UI can surface "conflict", "not_found",
      // "invalid_slug", etc. as actionable messages instead of a generic
      // 500). SkillValidationError additionally carries the structured
      // validation payload that powers the compliance panel.
      if (error instanceof SkillValidationError) {
        this.ws.sendText(
          JSON.stringify({
            type: "response",
            id: frame.id,
            ok: false,
            error: {
              code: error.code,
              message: error.message,
              validation: error.validation,
            },
          }),
        );
        return;
      }
      if (error instanceof SkillManagerError) {
        this.ws.sendText(
          JSON.stringify({
            type: "response",
            id: frame.id,
            ok: false,
            error: {
              code: error.code,
              message: error.message,
            },
          }),
        );
        return;
      }
      if (error instanceof DialogGatewayError || hasStructuredErrorCode(error)) {
        this.ws.sendText(
          JSON.stringify({
            type: "response",
            id: frame.id,
            ok: false,
            error: {
              code: error.code,
              message: error instanceof Error ? error.message : String(error),
              ...("details" in error && error.details !== undefined ? { details: error.details } : {}),
            },
          }),
        );
        return;
      }
      this.ws.sendText(
        JSON.stringify({
          type: "response",
          id: frame.id,
          ok: false,
          error: {
            code: "gateway_request_failed",
            message: error instanceof Error ? error.message : String(error),
          },
        }),
      );
    }
  }

  private dispatchRequest(frame: WsRequestFrame): Promise<unknown> {
    switch (frame.method) {
      case "steer_turn":
        return this.options.gateway.steerTurn(frame.params as never);
      case "cancel_steer":
        return this.options.gateway.cancelSteer(frame.params as never);
      case "abort_turn":
        if (typeof (frame.params as { requestId?: unknown })?.requestId === "string") {
          const turn = this.inFlightRequests.get((frame.params as { requestId: string }).requestId);
          turn?.controller.abort("consumer_closed");
          return (turn?.done ?? Promise.resolve()).then(() => ({ ok: true }));
        }
        return this.options.gateway.abortTurn(frame.params as never).then(() => ({ ok: true }));
      case "list_sessions":
        return this.options.gateway.listSessions(frame.params as never);
      case "resume_session":
        return this.options.gateway.resumeSession(frame.params as never);
      case "new_session":
        return this.options.gateway.newSession(frame.params as never);
      case "close_project_sessions":
        if (!this.options.gateway.closeProjectSessions) throw new Error("Project session closure is unavailable.");
        return this.options.gateway.closeProjectSessions(frame.params as never);
      case "close_session":
        return this.options.gateway.closeSession(frame.params as never).then(() => ({ ok: true }));
      case "record_agent_status_message":
        if (this.options.gateway.recordAgentStatusMessage) {
          return this.options.gateway.recordAgentStatusMessage(frame.params as never);
        }
        return Promise.resolve({ recorded: false });
      case "describe_server":
        return this.options.gateway.describeServer();
      case "project_files_list":
        return this.requireCapability("project_files_list", "projectFilesList", frame.params);
      case "commands_list":
        return this.requireCapability("commands_list", "commandsList", frame.params);
      case "model_catalog_list":
        return this.requireCapability("model_catalog_list", "modelCatalogList", frame.params);
      case "session_model_get":
        return this.requireCapability("session_model_get", "sessionModelGet", frame.params);
      case "session_model_set":
        return this.requireCapability("session_model_set", "sessionModelSet", frame.params);
      case "session_model_clear":
        return this.requireCapability("session_model_clear", "sessionModelClear", frame.params);
      case "active_turn_snapshot":
        if (this.options.gateway.getActiveTurnSnapshot) {
          return this.options.gateway.getActiveTurnSnapshot(frame.params as never);
        }
        return Promise.resolve({
          active: false,
          sessionKey: (frame.params as { sessionKey?: string } | undefined)?.sessionKey ?? "",
          events: [],
        });
      case "cron_create":
        return this.options.gateway.cronCreate(frame.params as never);
      case "cron_reminder_list":
        return this.options.gateway.cronReminderList?.(frame.params as never) ?? Promise.reject(new Error("Scheduled reminders are unavailable"));
      case "cron_reminder_dismiss":
        return this.options.gateway.cronReminderDismiss?.(frame.params as never) ?? Promise.reject(new Error("Scheduled reminders are unavailable"));
      case "cron_list":
        return this.options.gateway.cronList(frame.params as never);
      case "cron_update":
        return this.options.gateway.cronUpdate(frame.params as never);
      case "cron_delete":
        return this.options.gateway.cronDelete(frame.params as never);
      case "cron_stop":
        return this.options.gateway.cronStop(frame.params as never);
      case "cron_run_now":
        return this.options.gateway.cronRunNow(frame.params as never);
      case "elicitation_respond":
        return this.options.gateway.respondElicitation(frame.params as never);
      case "permission_decide":
        return this.options.gateway.permissionDecide(frame.params as never);
      case "grant_session_permission":
        return this.options.gateway.grantSessionPermission(frame.params as never);
      case "read_session_messages":
        return this.options.gateway.readSessionMessages(frame.params as never);
      case "read_subagent_messages":
        return this.options.gateway.readSubagentMessages(frame.params as never);
      case "fork_session":
        return this.options.gateway.forkSession(frame.params as never);
      case "manage_checkpoints":
        if (!this.options.gateway.manageCheckpoints) throw new Error("File checkpoints are unavailable on this Gateway.");
        return this.options.gateway.manageCheckpoints(frame.params as never);
      case "replace_last_turn":
        return this.options.gateway.replaceLastTurn(frame.params as never);
      case "finalize_last_turn_replacement":
        return this.options.gateway.finalizeLastTurnReplacement(frame.params as never);
      case "list_projects":
        return this.options.gateway.listProjects();
      case "describe_project":
        return this.options.gateway.describeProject(frame.params as never);
      case "reload_config":
        if (this.options.gateway.reloadConfig) {
          return this.options.gateway.reloadConfig();
        }
        return Promise.resolve({ reloaded: false, reason: "unsupported" });
      case 'python_runtime_status':
        return this.options.gateway.getPythonRuntimeStatus?.((frame.params as { initialize?: unknown })?.initialize === false ? { initialize: false } : undefined)
          ?? Promise.resolve({ enabled: true, state: 'unavailable', reason: 'not-installed' });
      case 'permission_catalog': {
        const key = (frame.params as { projectKey?: unknown })?.projectKey;
        if (!this.options.gateway.getPermissionCatalog) throw new Error("Permission catalog unavailable");
        return this.options.gateway.getPermissionCatalog(typeof key === 'string' && key ? key : undefined);
      }
      case 'git_runtime_status':
        return this.options.gateway.getGitRuntimeStatus?.()
          ?? Promise.resolve({ state: 'unavailable', source: 'system' });
      case "prepare_weixin_login":
        if (this.options.gateway.prepareWeixinLogin) {
          return this.options.gateway.prepareWeixinLogin();
        }
        return Promise.resolve({
          requested: false,
          requestedAt: new Date().toISOString(),
          reason: "unsupported",
        });
      case "reload_extensions":
        if (this.options.gateway.reloadExtensions) {
          return this.options.gateway.reloadExtensions(frame.params as never);
        }
        return Promise.resolve({ reloaded: false, reason: "unsupported" });
      case "skill_list":
        return requireSkillMethod(this.options.gateway.skillsList, this.options.gateway)(frame.params as never);
      case "skill_read":
        return requireSkillMethod(this.options.gateway.skillRead, this.options.gateway)(frame.params as never);
      case "skill_write":
        return requireSkillMethod(this.options.gateway.skillWrite, this.options.gateway)(frame.params as never);
      case "skill_create":
        return requireSkillMethod(this.options.gateway.skillCreate, this.options.gateway)(frame.params as never);
      case "skill_set_enabled":
        return requireSkillMethod(this.options.gateway.skillSetEnabled, this.options.gateway)(frame.params as never);
      case "skill_delete":
        return requireSkillMethod(this.options.gateway.skillDelete, this.options.gateway)(frame.params as never);
      case "skill_import":
        return requireSkillMethod(this.options.gateway.skillImport, this.options.gateway)(frame.params as never);
      case "skill_validate":
        return requireSkillMethod(this.options.gateway.skillValidate, this.options.gateway)(frame.params as never);
      case "skill_scan":
        return requireSkillMethod(this.options.gateway.skillScan, this.options.gateway)(frame.params as never);
      case "always_on_apply":
        if (this.options.gateway.alwaysOnApply) {
          return this.options.gateway.alwaysOnApply(frame.params as never);
        }
        return Promise.resolve({ sessionKey: "", error: { code: "not_configured", message: "Always-On apply not available" } });
      case "always_on_rerun_plan":
        if (this.options.gateway.alwaysOnRerunPlan) {
          return this.options.gateway.alwaysOnRerunPlan(frame.params as never);
        }
        return Promise.resolve({ runId: "", error: { code: "not_configured", message: "Always-On rerun not available" } });
      default:
        throw new Error(`Unknown gateway method ${(frame as { method?: string }).method}.`);
    }
  }

  private requireCapability(
    capability: string,
    method: "projectFilesList" | "commandsList" | "modelCatalogList" | "sessionModelGet" | "sessionModelSet" | "sessionModelClear",
    params: unknown,
  ): Promise<unknown> {
    const handler = this.options.gateway[method] as ((input: never) => Promise<unknown>) | undefined;
    if (!handler) {
      return Promise.reject(Object.assign(new Error(`Gateway capability ${capability} is unavailable.`), {
        code: "CAPABILITY_UNAVAILABLE",
      }));
    }
    return handler.call(this.options.gateway, params as never);
  }
}

function hasStructuredErrorCode(error: unknown): error is Error & { code: string; details?: unknown } {
  return error instanceof Error
    && typeof (error as Error & { code?: unknown }).code === "string";
}

/**
 * Guard for optional Skill RPC methods on the Gateway. The Gateway
 * interface marks every `skill*` method as optional so older
 * RemoteGateway-backed servers don't break the type contract. When a
 * client invokes a method this server's gateway doesn't implement, we
 * fail with a structured `not_configured` error instead of crashing
 * the dispatcher.
 */
function requireSkillMethod<TArg, TRet>(
  method: ((arg: TArg) => Promise<TRet>) | undefined,
  gateway: Gateway,
): (arg: TArg) => Promise<TRet> {
  if (!method) {
    throw new SkillManagerError(
      "not_configured",
      "Skill management is not enabled on this gateway.",
    );
  }
  return method.bind(gateway);
}

function isHelloFrame(value: unknown): value is WsHelloFrame {
  return (
    isRecord(value) &&
    value.type === "hello" &&
    typeof value.protocolVersion === "string" &&
    typeof value.clientName === "string" &&
    typeof value.clientVersion === "string" &&
    typeof value.token === "string"
  );
}

function isRequestFrame(value: unknown): value is WsRequestFrame {
  return (
    isRecord(value) &&
    value.type === "request" &&
    typeof value.id === "string" &&
    typeof value.method === "string"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
