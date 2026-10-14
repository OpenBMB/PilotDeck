import type { LoopPluginInstance, LoopStage } from "./protocol.js";

export function orderPlugins<T extends { id: string; plugin?: LoopPluginInstance }>(entries: readonly T[], stage: LoopStage): T[] {
  const remaining = new Set(entries.map(e => e.id));
  const prerequisites = new Map(entries.map(e => [e.id, new Set<string>()]));
  for (const entry of entries) {
    const order = entry.plugin?.order?.[stage];
    for (const id of order?.after ?? []) if (remaining.has(id)) prerequisites.get(entry.id)!.add(id);
    for (const id of order?.before ?? []) if (remaining.has(id)) prerequisites.get(id)!.add(entry.id);
  }
  const result: T[] = [];
  while (remaining.size) {
    const next = entries.find(e => remaining.has(e.id) && [...prerequisites.get(e.id)!].every(id => !remaining.has(id)));
    if (!next) throw new Error(`Cyclic AgentLoop plugin ordering at ${stage}`);
    result.push(next); remaining.delete(next.id);
  }
  return result;
}
