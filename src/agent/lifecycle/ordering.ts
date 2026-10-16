export function orderLifecycleUnits<T extends { id: string }>(
  entries: readonly T[],
  ordering: (entry: T) => { before?: readonly string[]; after?: readonly string[] } | undefined,
  context: string,
): T[] {
  const remaining = new Set(entries.map(entry => entry.id));
  if (remaining.size !== entries.length) throw new Error(`Duplicate lifecycle unit identity in ${context}`);
  const prerequisites = new Map(entries.map(entry => [entry.id, new Set<string>()]));
  for (const entry of entries) {
    const order = ordering(entry);
    for (const id of order?.after ?? []) if (remaining.has(id)) prerequisites.get(entry.id)!.add(id);
    for (const id of order?.before ?? []) if (remaining.has(id)) prerequisites.get(id)!.add(entry.id);
  }
  const result: T[] = [];
  while (remaining.size) {
    const next = entries.find(entry => remaining.has(entry.id) && [...prerequisites.get(entry.id)!].every(id => !remaining.has(id)));
    if (!next) throw new Error(`Cyclic ${context}`);
    result.push(next);
    remaining.delete(next.id);
  }
  return result;
}
