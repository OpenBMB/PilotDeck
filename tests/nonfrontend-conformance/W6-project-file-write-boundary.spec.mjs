import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ProjectFileService, WorkspaceBoundaryError } from '../../dist/src/adapters/web/projectFiles.js';

const artifacts = process.env.W6_ARTIFACT_ROOT;
assert.ok(artifacts, 'isolated artifact root required');

for (const kind of ['file', 'directory']) {
  test(`project file write rejects an existing ${kind} symlink to a sibling workspace`, async () => {
    const root = await mkdtemp(join(artifacts, 'project-write-boundary-'));
    const project = join(root, 'project');
    const sibling = join(root, 'sibling');
    try {
      await mkdir(project);
      await mkdir(sibling);
      const target = join(sibling, 'original.txt');
      await writeFile(target, 'original sibling value');
      const link = join(project, 'link');
      await symlink(kind === 'file' ? target : sibling, link);
      const service = new ProjectFileService({ projectRoot: project });
      const relative = kind === 'file' ? 'link' : 'link/original.txt';
      const result = await service.writeFile(relative, 'replacement').then(() => ({ wrote: true }), error => ({ error }));
      const actual = await readFile(target, 'utf8');
      assert.equal(actual, 'original sibling value', 'write must not follow a symlink beyond its declared project boundary');
      assert.ok(result.error instanceof WorkspaceBoundaryError);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}
