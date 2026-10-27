import assert from "node:assert/strict";
import test from "node:test";
import { renderBrowserUserDialog } from "../../packages/sdk/src/browser-dialog.js";
import type { PilotDeckUserDialogRequest } from "../../packages/sdk/src/types.js";

for (const dialogKind of ["input", "select", "confirm", "form"] as const) {
  test(`browser ${dialogKind} discards an asynchronous driver answer after cancellation`, async () => {
    const controller = new AbortController();
    let release!: (value: string | boolean) => void;
    let started!: () => void;
    const admitted = new Promise<void>(resolve => { started = resolve; });
    const pending = new Promise<string | boolean>(resolve => { release = resolve; });
    const request = { requestId: "request", dialogKind, payload: { prompt: "Value?",
      choices: [{ value: "value" }], schema: { type: "object" } } } as PilotDeckUserDialogRequest;
    const result = renderBrowserUserDialog(request, { signal: controller.signal, driver: {
      prompt() { started(); return pending as Promise<string>; }, confirm() { started(); return pending as Promise<boolean>; },
      alert() { assert.fail("aborted answer must not trigger validation alerts"); },
    } });
    await admitted;
    controller.abort();
    release(dialogKind === "confirm" ? true : dialogKind === "form" ? '{"value":"late"}' : "1");
    assert.deepEqual(await result, { behavior: "cancelled", reason: "browser dialog was aborted" });
  });
}
