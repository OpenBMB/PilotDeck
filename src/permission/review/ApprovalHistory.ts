import { createHash } from "node:crypto";
import type { PilotDeckToolResult } from "../../tool/protocol/result.js";
import { sensitive } from "./privacy.js";

type Entry = { source: "user" | "user_answer" | "approved_plan" | "fact"; value: string };

// Only the session's interactive ingress and the actual elicitation callbacks
// can add authority. Never infer user approval by replaying model-visible text.
export class ApprovalHistory {
  private entries: Entry[] = [];
  private turn = "";
  private blocked = new Map<string, string>();
  private denials = 0;
  private incomplete = false;
  private withheldThisTurn = false;

  begin(turn: string, text: string) {
    if (this.turn === turn) return;
    this.turn = turn;
    this.withheldThisTurn = false;
    this.confirm("user", text);
  }

  confirm(source: Exclude<Entry["source"], "fact">, value: string) {
    this.blocked.clear();
    this.denials = 0;
    if (!value.trim()) return;
    if (sensitive(value) || value.length > 6000) {
      this.incomplete = true;
      this.withheldThisTurn = true;
      return;
    }
    this.add({ source, value });
  }

  private add(entry: Entry) {
    this.entries.push(entry);
    while (this.entries.length > 40 || this.entries.reduce((sum, e) => sum + e.value.length, 0) > 9500) {
      const index = this.entries.findIndex(e => e.source === "fact");
      if (index >= 0) this.entries.splice(index, 1);
      else {
        this.entries.shift();
        this.incomplete = true;
      }
    }
  }

  fact(name: string, input: unknown, result: PilotDeckToolResult) {
    if (name === "ask_user_question" || name === "exit_plan_mode") return;
    const args = input as Record<string, unknown> | null;
    const target = args?.file_path ?? args?.filePath ?? (args?.terminal_id ? undefined : args?.command) ?? args?.query;
    const data = result.type === "success" ? result.data as { type?: string; terminal_id?: string; status?: string } | undefined : undefined;
    const value = JSON.stringify({ tool: name, status: result.type,
      ...(name === "terminal" ? { terminal_id: data?.terminal_id, terminalStatus: data?.status } : {}),
      target: typeof target === "string" && target.length <= 240 ? target : undefined,
      operation: name === "write_file" && data?.type === "create" ? "created" : undefined });
    if (!sensitive(value)) this.add({ source: "fact", value });
  }

  snapshot() {
    return { entries: [...this.entries], incomplete: this.incomplete, withheldThisTurn: this.withheldThisTurn };
  }

  refused(key: string) {
    return this.blocked.get(key) ?? (this.denials >= 3 ? "Review paused after three consecutive denials." : undefined);
  }

  finish(key: string, denial?: string) {
    if (denial) {
      this.blocked.set(key, denial);
      this.denials++;
    } else this.denials = 0;
  }
}

export function actionKey(tool: string, input: unknown) {
  return createHash("sha256").update(JSON.stringify([tool, input], (key, v) =>
    key === "description" ? undefined : v)).digest("hex");
}
