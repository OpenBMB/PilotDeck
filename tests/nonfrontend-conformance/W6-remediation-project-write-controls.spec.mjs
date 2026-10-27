import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { ProjectFileService, WorkspaceBoundaryError } from '../../dist/src/adapters/web/projectFiles.js';

test('project writes preserve nested creation and links within the same canonical workspace', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'write-positive-'));
  try {
    const service = new ProjectFileService({ projectRoot: root });
    await service.writeFile('new/nested/file.txt', 'nested');
    assert.equal(await readFile(join(root, 'new/nested/file.txt'), 'utf8'), 'nested');
    await symlink(join(root, 'new'), join(root, 'inside'));
    await service.writeFile('inside/second.txt', 'linked');
    assert.equal(await readFile(join(root, 'new/second.txt'), 'utf8'), 'linked');
    await mkdir(join(root, 'existing'));
    await symlink(join(root, 'missing'), join(root, 'dangling'));
    await assert.rejects(service.writeFile('dangling/file.txt', 'forbidden'), WorkspaceBoundaryError);
  } finally { await rm(root, { recursive: true, force: true }); }
});
