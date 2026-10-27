import assert from "node:assert/strict";
import test from "node:test";
import { renderDomBrowserUserDialog } from "../../packages/sdk/src/browser-dom-dialog.js";
import { acceptsFormDialogAnswer, validateFormDialogSchema } from "../../src/tool/dialog/FormDialogSchema.js";

class Element {
  children: Element[] = []; listeners = new Map<string, Set<Function>>(); parent?: Element;
  value = ""; name = ""; textContent = "";
  constructor(readonly tagName: string) {}
  append(...nodes: Element[]) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  setAttribute() {}
  addEventListener(type: string, callback: Function) { const set = this.listeners.get(type) ?? new Set(); set.add(callback); this.listeners.set(type, set); }
  removeEventListener(type: string, callback: Function) { this.listeners.get(type)?.delete(callback); }
  checkValidity() { return true; }
  emit(type: string) { for (const callback of this.listeners.get(type) ?? []) callback({ preventDefault() {} }); }
  remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = undefined; } }
}

const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", additionalProperties: false,
  properties: { node: { $ref: "#/$defs/node" } }, required: ["node"],
  $defs: { node: { type: "object", additionalProperties: false, properties: {
    value: { type: "string" }, child: { $ref: "#/$defs/node" },
  }, required: ["value"] } },
};

test("original schema authority accepts finite Draft2020 recursive answer and legacy mode refuses cycles", () => {
  const validated = validateFormDialogSchema(schema);
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(acceptsFormDialogAnswer(validated.schema, { node: { value: "root", child: { value: "leaf" } } }), true);
    assert.equal(acceptsFormDialogAnswer(validated.schema, { node: { value: "root", child: { value: 7 } } }), false);
  }
  const { $schema, ...legacy } = schema;
  const refused = validateFormDialogSchema(legacy);
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.match(refused.message, /circular reference/);
});

test("DOM recursive standard schema renders bounded JSON continuation and preserves original finite answer", async () => {
  const elements: Element[] = []; const body = new Element("body"); const controller = new AbortController();
  const document = { body, createElement(tag: string) {
    assert.ok(elements.length < 200, "recursive schema must not eagerly expand an unbounded form");
    const element = new Element(tag); elements.push(element); return element;
  } };
  const pending = renderDomBrowserUserDialog({ requestId: "original-recursive", dialogKind: "form",
    payload: { prompt: "original", schema, sessionId: "session", toolCallId: "tool", toolName: "request_user_form" } } as any,
  { document: document as any, signal: controller.signal });
  pending.catch(() => {});
  try {
    const json = elements.find(element => element.tagName === "textarea" && element.name === "node.child");
    assert.ok(json, "recursive branch needs a finite JSON input");
    elements.find(element => element.name === "node.value")!.value = "root";
    json.value = JSON.stringify({ value: "leaf" });
    elements.find(element => element.tagName === "form")!.emit("submit");
    assert.deepEqual(await pending, { behavior: "answered", value: { node: { value: "root", child: { value: "leaf" } } } });
    assert.equal(body.children.length, 0);
  } finally { controller.abort(); await pending.catch(() => {}); }
});

async function answerRecursiveSchema(candidate: unknown, fill: (elements: Element[]) => void, expected: unknown) {
  const validated = validateFormDialogSchema(candidate);
  assert.equal(validated.ok, true);
  if (validated.ok) assert.equal(acceptsFormDialogAnswer(validated.schema, expected), true);
  const elements: Element[] = []; const body = new Element("body"); const controller = new AbortController();
  const document = { body, createElement(tag: string) {
    assert.ok(elements.length < 200, "recursive schema must remain bounded, including deferred controls");
    const element = new Element(tag); elements.push(element); return element;
  } };
  const pending = renderDomBrowserUserDialog({ requestId: "recursive-profiles", dialogKind: "form",
    payload: { prompt: "original", schema: candidate, sessionId: "session", toolCallId: "tool", toolName: "request_user_form" } } as any,
  { document: document as any, signal: controller.signal });
  pending.catch(() => {});
  try {
    fill(elements);
    elements.find(element => element.tagName === "form")!.emit("submit");
    assert.deepEqual(await pending, { behavior: "answered", value: expected });
    assert.equal(body.children.length, 0);
  } finally { controller.abort(); await pending.catch(() => {}); }
}

test("DOM mutually recursive standard schemas keep sibling references independently typed", async () => {
  const candidate = { ...schema, properties: { left: { $ref: "#/$defs/a" }, right: { $ref: "#/$defs/a" } },
    required: ["left", "right"], $defs: {
      a: { type: "object", additionalProperties: false, properties: { value: { type: "string" }, b: { $ref: "#/$defs/b" } }, required: ["value"] },
      b: { type: "object", additionalProperties: false, properties: { a: { $ref: "#/$defs/a" } } },
    } };
  await answerRecursiveSchema(candidate, elements => {
    for (const name of ["left", "right"]) {
      const value = elements.find(element => element.name === `${name}.value`);
      assert.equal(value?.tagName, "input");
      value!.value = name;
      const continuation = elements.find(element => element.name === `${name}.b.a`);
      assert.equal(continuation?.tagName, "textarea");
      continuation!.value = JSON.stringify({ value: "leaf" });
    }
  }, { left: { value: "left", b: { a: { value: "leaf" } } }, right: { value: "right", b: { a: { value: "leaf" } } } });
});

test("DOM recursive array items retain ancestry when adding deferred rows", async () => {
  const candidate = { ...schema, $defs: { node: { type: "object", additionalProperties: false,
    properties: { value: { type: "string" }, children: { type: "array", minItems: 1, items: { $ref: "#/$defs/node" } } },
    required: ["value"] } } };
  await answerRecursiveSchema(candidate, elements => {
    elements.find(element => element.name === "node.value")!.value = "root";
    elements.find(element => element.tagName === "button" && element.textContent === "Add item")!.emit("click");
    for (const index of [0, 1]) {
      const continuation = elements.find(element => element.name === `node.children[${index}]`);
      assert.equal(continuation?.tagName, "textarea");
      continuation!.value = JSON.stringify({ value: `leaf${index}` });
    }
  }, { node: { value: "root", children: [{ value: "leaf0" }, { value: "leaf1" }] } });
});

test("DOM recursive allOf keeps merged first-level controls and bounds the next reference", async () => {
  const candidate = { ...schema, $defs: { node: { allOf: [
    { type: "object", properties: { value: { type: "string" } }, required: ["value"] },
    { type: "object", properties: { child: { $ref: "#/$defs/node" } } },
  ] } } };
  await answerRecursiveSchema(candidate, elements => {
    elements.find(element => element.name === "node.value")!.value = "root";
    const continuation = elements.find(element => element.name === "node.child");
    assert.equal(continuation?.tagName, "textarea");
    continuation!.value = JSON.stringify({ value: "leaf" });
  }, { node: { value: "root", child: { value: "leaf" } } });
});

test("DOM recursive union retains ancestry after selecting another branch", async () => {
  const candidate = { ...schema, $defs: { node: { oneOf: [
    { type: "object", additionalProperties: false, properties: { value: { type: "string" } }, required: ["value"] },
    { type: "object", additionalProperties: false, properties: { child: { $ref: "#/$defs/node" } }, required: ["child"] },
  ] } } };
  await answerRecursiveSchema(candidate, elements => {
    const selector = elements.find(element => element.name === "node.$variant")!;
    selector.value = "1"; selector.emit("change");
    const continuation = elements.find(element => element.name === "node.child");
    assert.equal(continuation?.tagName, "textarea");
    continuation!.value = JSON.stringify({ value: "leaf" });
  }, { node: { child: { value: "leaf" } } });
});
