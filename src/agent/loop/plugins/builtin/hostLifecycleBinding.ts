import type { AgentLoopInput } from "../../AgentLoopInput.js";
import type { DeepReadonly, LoopHandler, LoopSnapshot, LoopStage } from "../protocol.js";

const handlers = new WeakMap<LoopHandler<LoopStage>, LoopStage>();
const owners = new WeakMap<LoopHandler<LoopStage>, object>();
const calls = new WeakMap<object, { handler: LoopHandler<LoopStage>; input: AgentLoopInput }>();

/** Private built-in closure identity, independent of plugin names and JSON snapshots. */
export function hostLifecycleHook(stage: LoopStage,
  execute: (view: DeepReadonly<LoopSnapshot>, input: AgentLoopInput) => ReturnType<LoopHandler<LoopStage>>,
): LoopHandler<LoopStage> {
  const handler: LoopHandler<LoopStage> = view => {
    const call = calls.get(view);
    if (!call || call.handler !== handler) throw new Error("Host lifecycle call binding is unavailable or reused");
    calls.delete(view);
    return execute(view, call.input);
  };
  handlers.set(handler, stage);
  return handler;
}

export function bindHostLifecycleCall(handler: LoopHandler<LoopStage>, stage: LoopStage,
  view: LoopSnapshot, input: AgentLoopInput, owner: object): () => void {
  const expected = handlers.get(handler);
  if (!expected) return () => {};
  if (expected !== stage || (owners.has(handler) && owners.get(handler) !== owner)) {
    throw new Error("Host lifecycle stage or runtime binding conflict");
  }
  owners.set(handler, owner);
  calls.set(view, { handler, input });
  return () => { calls.delete(view); };
}
