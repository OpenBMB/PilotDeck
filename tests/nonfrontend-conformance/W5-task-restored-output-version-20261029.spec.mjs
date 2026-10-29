import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {syncBuiltinESMExports} from 'node:module';
import test from 'node:test';
import {TaskOutputStore} from '../../src/task/storage/TaskOutputStore.js';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

function fixture(mode, missing = false) {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const directory = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `task-restored-${mode}-`));
  const file = path.join(directory, 'original.log');
  if (!missing) fs.writeFileSync(file, 'AAAABBBB');
  const output = new TaskOutputStore({taskId: 'original', diskSpillDir: directory, maxMemoryBytes: 4,
    restore: {expectedTotalBytes: missing ? 0 : 8, confirmedBytes: missing ? 0 : 8}});
  return {directory, file, output};
}

for (const mode of ['overwrite', 'replace', 'delete', 'truncate', 'late-empty-file']) {
  test(`W5 restored task output refuses ${mode} after recovery before returning disk or memory`, async () => {
    const f = fixture(mode, mode === 'late-empty-file');
    try {
      assert.equal(f.output.readSlice(0, 8).content, mode === 'late-empty-file' ? '' : 'AAAABBBB');
      if (mode === 'overwrite') {
        const before = fs.statSync(f.file);
        fs.writeFileSync(f.file, 'CCCCDDDD');
        fs.utimesSync(f.file, before.atime, before.mtime);
      } else if (mode === 'replace') {
        fs.writeFileSync(path.join(f.directory, 'replacement'), 'CCCCDDDD');
        fs.renameSync(path.join(f.directory, 'replacement'), f.file);
      } else if (mode === 'delete') fs.unlinkSync(f.file);
      else if (mode === 'truncate') fs.truncateSync(f.file, 2);
      else fs.writeFileSync(f.file, '');
      assert.throws(() => f.output.readSlice(0, 8), /Restored task output/);
      assert.throws(() => f.output.readSlice(4, 4), /Restored task output/);
      fs.writeFileSync(path.join(f.directory, 'observations.json'), JSON.stringify({mode, diskAndMemoryReadsRefused: true}));
    } finally { await f.output.close(); }
  });
}

test('W5 restored task output refuses mutation during native disk read', async () => {
  const f = fixture('read-race'), read = fs.readSync;
  let changed = false;
  fs.readSync = (...args) => {
    const count = read(...args);
    if (!changed) { changed = true; fs.writeFileSync(f.file, 'CCCCDDDD'); }
    return count;
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => f.output.readSlice(0, 8), /changed while reading/);
    assert.equal(changed, true);
    fs.writeFileSync(path.join(f.directory, 'observations.json'), JSON.stringify({changed, mixedSliceRefused: true}));
  } finally { fs.readSync = read; syncBuiltinESMExports(); await f.output.close(); }
});

test('W5 restored task output refuses mutation during initial recovery read', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const directory = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-restored-load-race-'));
  const file = path.join(directory, 'original.log'); fs.writeFileSync(file, 'AAAABBBB');
  const read = fs.readFileSync;
  let changed = false;
  fs.readFileSync = (...args) => {
    const bytes = read(...args);
    if (!changed && (typeof args[0] === 'number' || String(args[0]) === file)) {
      changed = true; fs.writeFileSync(file, 'CCCCDDDD');
    }
    return bytes;
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => new TaskOutputStore({taskId: 'original', diskSpillDir: directory,
      restore: {expectedTotalBytes: 8, confirmedBytes: 8}}), /Could not restore task output/);
    assert.equal(changed, true);
    fs.writeFileSync(path.join(directory, 'observations.json'), JSON.stringify({changed, recoveryRefused: true}));
  } finally { fs.readFileSync = read; syncBuiltinESMExports(); }
});

test('W5 unchanged restored task output preserves disk and memory paging', async () => {
  const f = fixture('unchanged');
  try {
    assert.deepEqual(f.output.readSlice(0, 4), {content: 'AAAA', nextOffset: 4, totalBytes: 8, truncated: false});
    assert.deepEqual(f.output.readSlice(4, 4), {content: 'BBBB', nextOffset: 8, totalBytes: 8, truncated: false});
    fs.writeFileSync(path.join(f.directory, 'observations.json'), JSON.stringify({unchangedPaging: true}));
  } finally { await f.output.close(); }
});

test('W5 native recovered Runtime getOutput refuses changed output without replay or metadata writes', async () => {
  const f = fixture('runtime'), metadata = path.join(f.directory, 'state.json');
  const task = {taskId: 'original', type: 'local_bash', kind: 'bash', command: 'never-replay', cwd: f.directory,
    sessionId: 'original-session', agentId: 'original-agent', status: 'completed',
    startedAt: '2026-10-29T00:00:00Z', endedAt: '2026-10-29T00:00:01Z',
    completionStatusSentInAttachment: false, lastReportedTotalLines: 0, isBackgrounded: true,
    interrupted: false, outputBytes: 8};
  fs.writeFileSync(metadata, JSON.stringify({version: 1, snapshotId: 'original-publication', tasks: [
    {task, output: {totalBytes: 8, confirmedBytes: 8, persisted: true}},
  ]}));
  const before = fs.readFileSync(metadata), mtime = String(fs.statSync(metadata, {bigint: true}).mtimeNs);
  let starts = 0, completions = 0;
  const runtime = new BackgroundTaskRuntime({projectId: f.directory, diskSpillDir: f.directory,
    snapshotStore: new JsonFileBackgroundTaskSnapshotStore({filePath: metadata}),
    shell: {async start() { starts++; assert.fail('No recovered process replay'); }},
    onCompletion() { completions++; }});
  try {
    assert.equal(runtime.getOutput('original', 0).content, 'AAAABBBB');
    fs.writeFileSync(f.file, 'CCCCDDDD');
    assert.throws(() => runtime.getOutput('original', 0), /Restored task output/);
    assert.equal(runtime.get('original').status, 'completed');
    assert.equal(runtime.get('original').sessionId, 'original-session');
    assert.equal(runtime.get('original').agentId, 'original-agent');
    assert.deepEqual({starts, completions}, {starts: 0, completions: 0});
    assert.ok(fs.readFileSync(metadata).equals(before));
    assert.equal(String(fs.statSync(metadata, {bigint: true}).mtimeNs), mtime);
    fs.writeFileSync(path.join(f.directory, 'observations.json'), JSON.stringify({runtimeReadRefused: true, starts,
      completions, metadataUnchanged: true, status: runtime.get('original').status}));
  } finally { await runtime.dispose(); await f.output.close(); }
});
