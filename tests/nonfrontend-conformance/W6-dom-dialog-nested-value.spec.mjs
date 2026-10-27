import assert from 'node:assert/strict';
import test from 'node:test';
import { createDomBrowserDialogDriver } from '../../packages/sdk/dist/browser-dom-dialog.js';

class Element {
  children = [];
  listeners = new Map();
  attributes = new Map();
  value = '';
  name = '';
  textContent = '';
  constructor(tagName) { this.tagName = tagName; }
  append(...nodes) {
    for (const node of nodes) { node.parent = this; this.children.push(node); }
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  addEventListener(type, fn) {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(fn);
    this.listeners.set(type, listeners);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn({ preventDefault() {} }); }
  checkValidity() { return true; }
  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
  }
}

function find(root, predicate) {
  if (predicate(root)) return root;
  for (const child of root.children) {
    const match = find(child, predicate);
    if (match) return match;
  }
}

test('nested form value preserves object property keys instead of control paths', async () => {
  const document = { body: new Element('body'), createElement: tag => new Element(tag) };
  const controller = new AbortController();
  const driver = createDomBrowserDialogDriver({ document });
  let result;
  const pending = driver.render({
    requestId: 'nested', dialogKind: 'form',
    payload: {
      sessionId: 's', toolCallId: 't', toolName: 'request_user_form', prompt: 'Metadata',
      schema: {
        type: 'object', additionalProperties: false, required: ['metadata'],
        properties: {
          metadata: {
            type: 'object', additionalProperties: false, required: ['owner'],
            properties: { owner: { type: 'string', default: 'sdk' } },
          },
        },
      },
    },
  }, { signal: controller.signal });
  pending.then(value => { result = value; });
  try {
    const input = find(document.body, element => element.name === 'metadata.owner');
    assert.equal(input.value, 'sdk');
    find(document.body, element => element.tagName === 'form').emit('submit');
    await Promise.resolve();
    assert.deepEqual(result, { behavior: 'answered', value: { metadata: { owner: 'sdk' } } },
      `valid input must settle; local error=${find(document.body, element => element.attributes.get('role') === 'alert')?.textContent}`);
    assert.equal(document.body.children.length, 0);
  } finally {
    controller.abort();
    await pending;
  }
});
