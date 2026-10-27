import { cpSync, existsSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = join(process.env.W6_ARTIFACT_ROOT, 'node22-native11');
if (existsSync(root)) throw new Error('Native dependency output already exists');
mkdirSync(root);
const source = realpathSync('ui/node_modules/better-sqlite3');
const target = join(root, 'better-sqlite3');
cpSync(source, target, { recursive: true, filter: path => !['node_modules', 'build'].includes(basename(path)) });
const dependencyRoot = join(source, '..');
mkdirSync(join(target, 'node_modules'));
for (const name of ['bindings', 'prebuild-install']) {
  symlinkSync(realpathSync(join(dependencyRoot, name)), join(target, 'node_modules', name));
}
const cached = join(process.env.HOME, '.npm/_prebuilds/f6bab8-better-sqlite3-v12.10.0-node-v127-darwin-arm64.tar.gz');
const result = spawnSync('tar', ['-xzf', cached, '-C', target],
  { cwd: target, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
console.log(result.stdout, result.stderr);
if (result.status !== 0) throw new Error('Isolated cached Node22 native installation failed');
const Database = createRequire(import.meta.url)(join(target, 'lib/index.js'));
const db = new Database(':memory:');
console.log(JSON.stringify({ node: process.version, abi: process.versions.modules, selected: target, value: db.prepare('SELECT 1 AS value').get().value }));
db.close();
