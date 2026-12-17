import { webHost } from "../../permission/policy/matchPermissionRule.js";

// Suggestions are never grants. Keep bounded, in-memory metadata only.
type Kind = "bash" | "terminal" | "domains";
type Item = { project: string; kind: Kind; value: string };

export class PermissionHistory {
  private items: Item[] = [];

  recordFetch(project: string, data: unknown) {
    const host = webHost(data);
    if (host && host.length <= 253 && /^[a-z0-9.-]+$/.test(host) && !host.includes("..")) this.add({ project, kind: "domains", value: host });
  }

  recordApproval(project: string, rules: string[]) {
    // Only use exact proposals that already passed the gateway's script and
    // secret filters. Keep only common actions, never free-form arguments.
    for (const rule of rules) {
      const [kind, ...parts] = rule.split(":");
      if (kind !== "bash" && kind !== "terminal") continue;
      const value = parts.join(":");
      if (!/^(npm|pnpm|yarn|cargo|go|make|gradle|mvn|git|docker|poetry|uv) /.test(value)) continue;
      const action = value.slice(value.indexOf(" ") + 1);
      if (/^(run )?(build|check|clean|dev|diff|format|install|lint|log|list|package|ps|start|status|test|typecheck|verify)$/.test(action)) {
        this.add({ project, kind, value });
      }
    }
  }

  private add(item: Item) {
    this.items = [item, ...this.items.filter(old =>
      old.project !== item.project || old.kind !== item.kind || old.value !== item.value)].slice(0, 120);
  }

  suggestions(project?: string) {
    const values = (kind: Kind) => [...new Set(this.items
      .filter(item => item.kind === kind && (!project || item.project === project))
      .map(item => item.value))].slice(0, 12);
    return { bash: values("bash"), terminal: values("terminal"), domains: values("domains") };
  }
}
