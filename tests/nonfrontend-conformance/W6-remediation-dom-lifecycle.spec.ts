import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { renderDomBrowserUserDialog } from "../../packages/sdk/src/browser-dom-dialog.js";

class Element {
  children: Element[] = []; listeners = new Map<string, Set<Function>>(); parent?: Element;
  value = ""; name = "";
  constructor(readonly tagName: string) {}
  append(...nodes: Element[]) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  setAttribute() {}
  addEventListener(type: string, callback: Function) { const listeners = this.listeners.get(type) ?? new Set(); listeners.add(callback); this.listeners.set(type, listeners); }
  removeEventListener(type: string, callback: Function) { this.listeners.get(type)?.delete(callback); }
  remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = undefined; } }
}

for (const scenario of ["mount-throw", "abort-before-append", "abort-after-append", "normal-abort"]) test(`DOM dialog releases original nodes/listeners on ${scenario}`, async () => {
  const elements: Element[] = []; const body = new Element("body"); const controller = new AbortController();
  const original = new Error("original controlled mount");
  const document = { body, createElement(tag: string) { const element = new Element(tag); elements.push(element); return element; } };
  body.append = (...nodes) => {
    if (scenario === "mount-throw") throw original;
    if (scenario === "abort-before-append") controller.abort();
    Element.prototype.append.call(body, ...nodes);
    if (scenario === "abort-after-append") controller.abort();
  };
  const pending = renderDomBrowserUserDialog({ requestId: "original-dialog", dialogKind: "input",
    payload: { prompt: "original", sessionId: "session", toolCallId: "tool", toolName: "request_user_input" } } as any,
  { document: document as any, signal: controller.signal });
  if (scenario === "mount-throw") await assert.rejects(pending, error => error === original);
  else {
    if (scenario === "normal-abort") controller.abort();
    assert.equal((await pending).behavior, "cancelled");
  }
  assert.equal(getEventListeners(controller.signal, "abort").length, 0);
  assert.equal(body.children.length, 0);
  assert.equal(elements.flatMap(element => [...element.listeners.values()]).reduce((sum, listeners) => sum + listeners.size, 0), 0);
});
