import assert from 'node:assert/strict';
import test from 'node:test';
import {createProjectSessionCatalog, ProjectSessionCatalogUnavailableError} from '../../src/session/catalog/ProjectSessionCatalog.ts';
import {createProjectSessionSearchPort, ProjectSessionSearchUnavailableError} from '../../src/session/search/ProjectSessionSearchPort.ts';
import {createProjectSessionTranscriptReader} from '../../src/session/history/ProjectSessionTranscriptReader.ts';

const input = Object.freeze({projectRoot: '/unavailable/w4-er-project', pilotHome: '/unavailable/w4-er-home', sessionId: 'original-session'});

test('W4 ER selected catalog and search reject missing methods before publication without acquiring persistence', () => {
  let creates = 0;
  const create = () => { creates++; assert.fail('Selection must not acquire persistence'); };
  for (const catalog of [{}, {list: false}]) {
    assert.throws(() => createProjectSessionCatalog({storageProvider: {create, catalog}}), /list/);
  }
  for (const search of [{}, {search: false}]) {
    assert.throws(() => createProjectSessionSearchPort({storageProvider: {create, search}}), /search/);
  }
  assert.equal(creates, 0);
});

test('W4 ER unavailable nonnative catalog and search refuse instead of native filesystem fallback', async () => {
  let creates = 0;
  const storageProvider = {create() { creates++; assert.fail('No persistence access'); }};
  const catalog = createProjectSessionCatalog({storageProvider});
  const search = createProjectSessionSearchPort({storageProvider});
  await assert.rejects(catalog.list(input), ProjectSessionCatalogUnavailableError);
  await assert.rejects(search.search({...input, query: 'original-query'}), ProjectSessionSearchUnavailableError);
  assert.equal(creates, 0);
});

test('W4 ER selected catalog and search preserve request result boundaries and original backend refusals', async () => {
  let creates = 0, lists = 0, searches = 0;
  const result = Object.freeze({query: 'original-query', matches: Object.freeze([]), truncated: true, sessionsScanned: 7});
  const listInput = Object.freeze({...input, limit: 2, offset: 3, includeInternal: false});
  const searchInput = Object.freeze({...input, query: 'original-query', limit: 2, includeInternal: false});
  const refusal = new Error('W4_ER_SELECTED_BACKEND_REFUSED');
  let fail = false;
  const selectedCatalog = {async list(value) { assert.equal(this, selectedCatalog); assert.equal(value, listInput); lists++; if (fail) throw refusal; return []; }};
  const selectedSearch = {async search(value) { assert.equal(this, selectedSearch); assert.equal(value, searchInput); searches++; if (fail) throw refusal; return result; }};
  const storageProvider = {create() { creates++; assert.fail('Read capability selection must not acquire persistence'); }, catalog: selectedCatalog, search: selectedSearch};
  const catalog = createProjectSessionCatalog({storageProvider});
  const search = createProjectSessionSearchPort({storageProvider});
  assert.equal(catalog, selectedCatalog);
  assert.equal(search, selectedSearch);
  assert.deepEqual(await catalog.list(listInput), []);
  assert.equal(await search.search(searchInput), result);
  fail = true;
  await assert.rejects(catalog.list(listInput), error => error === refusal);
  await assert.rejects(search.search(searchInput), error => error === refusal);
  assert.equal(creates, 0);
  assert.equal(lists, 2);
  assert.equal(searches, 2);
});

test('W4 ER reader digest propagates original incomplete diagnostics and refuses foreign identity without writes', async () => {
  let creates = 0, loads = 0, closes = 0, foreign = false;
  const diagnostic = {code: 'W4_ER_INCOMPLETE', message: 'selected backend incomplete'};
  const storageProvider = {create() {
    creates++;
    return {persistence: {
      async append() { assert.fail('No read-side append'); },
      async flush() { assert.fail('No read-side flush'); },
      async load() {
        loads++;
        return {entries: foreign ? [{type: 'session_metadata', sessionId: 'foreign', sequence: 1, createdAt: '2026-10-28T00:00:00Z'}] : [], diagnostics: [diagnostic]};
      },
      async close() { closes++; },
    }, projectionCheckpointStore: {}};
  }};
  const reader = createProjectSessionTranscriptReader({storageProvider});
  assert.equal(creates, 0);
  const read = await reader.read(input);
  assert.deepEqual(read.diagnostics, [diagnostic]);
  assert.notEqual(read.diagnostics[0], diagnostic);
  foreign = true;
  await assert.rejects(reader.readUserPromptDigest({...input, maxPrompts: 2, maxPromptLength: 8}));
  assert.equal(creates, 2);
  assert.equal(loads, 2);
  assert.equal(closes, 2);
});
