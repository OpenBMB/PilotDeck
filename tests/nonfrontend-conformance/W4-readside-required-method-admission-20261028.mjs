import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createProjectSessionReadSideBundle} from '../../src/session/history/ProjectSessionReadSideBundle.ts';

const cases = [
  {port: 'catalog', method: 'list'},
  {port: 'transcriptReader', method: 'read'},
  {port: 'transcriptReader', method: 'readUserPromptDigest'},
];

for (const input of cases) {
  test(`W4 actual read-side bundle refuses explicit ${input.port} missing ${input.method} before publication`, () => {
    let acquisitions = 0, calls = 0, published, failure;
    const catalog = {async list() { calls++; return []; }};
    const reader = {
      async read() { calls++; return {entries: [], diagnostics: []}; },
      async readUserPromptDigest() { calls++; return {prompts: []}; },
    };
    const selected = input.port === 'catalog' ? catalog : reader;
    delete selected[input.method];
    const provider = {create() { acquisitions++; assert.fail('Selection must not acquire storage'); }};
    try {
      published = createProjectSessionReadSideBundle({storageProvider: provider,
        sessionCatalog: catalog, sessionTranscriptReader: reader});
    } catch (error) { failure = error; }
    const observations = {input, selectedMethodType: typeof selected[input.method], bundlePublished: Boolean(published),
      selectedObjectPublished: published?.[input.port] === selected, publishedMethodType: typeof published?.[input.port]?.[input.method],
      records: published?.getModuleAssemblySnapshot().records ?? null, acquisitions, calls,
      failure: failure ? {name: failure.name, message: failure.message} : null,
      boundary: 'Actual ProjectSessionReadSideBundle explicit structural override slots; no supplied metadata, native fallback, read call, filesystem history, storage acquisition or public Gateway integration.'};
    fs.writeFileSync(path.join(process.env.TMPDIR, `${input.port}-${input.method}.json`), JSON.stringify(observations, null, 2));
    assert.ok(failure instanceof TypeError, `Missing required ${input.port}.${input.method} must refuse before bundle publication`);
    assert.equal(published, undefined);
    assert.equal(acquisitions, 0);
    assert.equal(calls, 0);
  });
}
