// @vitest-environment node
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { SearchIndex } from './searchIndex.js';

test('chat catalog excludes legacy recovery copies and preserves active session names', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'search-recovery-'));
  const sources = new Map();
  const index = Object.create(SearchIndex.prototype);
  index.pilotHome = root;
  index.store = {
    source: id => sources.get(id),
    upsertSource: source => sources.set(source.id, source),
    removeMissing: (_project, _kind, keep) => {
      for (const id of sources.keys()) if (!keep.has(id)) sources.delete(id);
    },
  };
  try {
    const chats = path.join(root, 'projects', 'project', 'chats');
    await mkdir(path.join(chats, '.recovery'), { recursive: true });
    for (const name of ['web-review.jsonl', 'web-review.jsonl.active.jsonl', 'research.active.jsonl']) {
      await writeFile(path.join(chats, name), '{}\n');
    }
    await writeFile(path.join(chats, '.recovery', 'web-review.jsonl'), '{}\n');
    await index.chatCatalog({ name: 'project', storageId: 'project', fullPath: root });
    assert.deepEqual([...sources.values()].map(source => source.session_id).sort(),
      ['research.active', 'web-review']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
