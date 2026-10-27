import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { parseFrontmatter } from '../../ui/server/utils/frontmatter.js';
import { replaceArguments } from '../../ui/server/utils/commandParser.js';

const require = createRequire(path.resolve('ui/package.json'));
const { parse: parseShellCommand } = require('shell-quote');
const literal = "$& $$ $` $'";
function fixture(outputs = []) {
  const calls = [];
  const source = readFileSync('ui/server/utils/commandParser.js', 'utf8').replace(/^import .*?;\n/gm, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({replaceArguments,processFileIncludes,processBashCommands,isPathSafe,validateCommand,parseCommand,sanitizeOutput})`, {
    fs: require('node:fs').promises, path, parseShellCommand, parseFrontmatter,
    promisify: () => async (...args) => { calls.push(args); const output = outputs.shift(); if (output instanceof Error) throw output; return output ?? { stdout: '' }; },
    execFile() { throw new Error('native execution prohibited'); }, process, logUiServerCatch() {},
  });
  return { ...api, calls };
}

test('Command arguments keep replacement metacharacters and inserted placeholders literal', () => {
  const f = fixture();
  assert.equal(f.replaceArguments('before $1 after', [literal]), `before ${literal} after`);
  assert.equal(f.replaceArguments('$ARGUMENTS | $1 | $2', ['$2', '$1']), '$2 $1 | $2 | $1');
  assert.equal(f.replaceArguments('$1/$1/$9', ['first']), 'first/first/');
  assert.equal(f.replaceArguments('', ['unused']), '');
});

test('Command includes preserve literal content and original whitespace at every occurrence', async () => {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'command-includes-'));
  try {
    await writeFile(path.join(root, 'a.txt'), literal); const f = fixture();
    assert.equal(await f.processFileIncludes('@a.txt\n@a.txt\t@a.txt', root), `${literal}\n${literal}\t${literal}`);
    await writeFile(path.join(root, 'b.txt'), 'nested @a.txt');
    assert.equal(await f.processFileIncludes('prefix @b.txt suffix', root), `prefix nested ${literal} suffix`);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Command output preserves literal tokens and does not replace generated command text', async () => {
  const f = fixture([{ stdout: literal }, { stdout: 'second' }]);
  assert.equal(await f.processBashCommands('!echo first\n!echo second'), `${literal}\nsecond`);
  const generated = fixture([{ stdout: '!echo second' }, { stdout: 'actual second' }]);
  assert.equal(await generated.processBashCommands('!echo first\n!echo second'), '!echo second\nactual second');
  assert.equal(f.calls.length, 2); assert.equal(f.calls[0][2].shell, false); assert.equal(f.calls[0][2].timeout, 30000);
  assert.deepEqual(Array.from(f.calls[0][1]), ['first']);
});

test('Command include lexical validation refuses external targets before reading', async () => {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'command-path-'));
  try {
    const base = path.join(root, 'project'); await mkdir(base); const f = fixture();
    await writeFile(path.join(root, 'outside.txt'), 'outside');
    await assert.rejects(f.processFileIncludes('@../outside.txt', base), /Invalid file path/);
    await assert.rejects(f.processFileIncludes('@missing.txt', base), /File not found/);
    assert.equal(f.isPathSafe('.', base), false);
    assert.equal(f.isPathSafe('nested/file.txt', base), true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Command parsing retains original allowlist, quoted args, output filtering and error mapping', async () => {
  const f = fixture(); assert.equal(f.validateCommand('echo "two words"').allowed, true);
  assert.deepEqual(Array.from(f.validateCommand('echo "two words"').args), ['two words']);
  for (const value of ['echo a; pwd', 'echo a | cat', 'unknown value']) assert.equal(f.validateCommand(value).allowed, false);
  assert.equal(f.sanitizeOutput('a\u0000b\u007fc\n\t'), 'abc\n\t');
  assert.equal(f.parseCommand('---\nname: fixture\n---\nbody').data.name, 'fixture');
  const failed = fixture([Object.assign(new Error('original failure'), { killed: true })]);
  await assert.rejects(failed.processBashCommands('!echo value'), /Command timeout: echo value/);
});

test('Command include confines native symlink targets to original selected root', async () => {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'command-symlink-'));
  try {
    const base = path.join(root, 'project'); const outside = path.join(root, 'outside'); await mkdir(base); await mkdir(outside);
    await writeFile(path.join(outside, 'external.txt'), 'outside content'); await writeFile(path.join(base, 'inside.txt'), 'inside content');
    await symlink(path.join(outside, 'external.txt'), path.join(base, 'escape.txt')); await symlink(outside, path.join(base, 'escape-dir'));
    await symlink(path.join(base, 'inside.txt'), path.join(base, 'internal.txt')); await symlink(base, path.join(root, 'selected-link'));
    const f = fixture();
    await assert.rejects(f.processFileIncludes('@escape.txt', base), /Invalid file path/);
    await assert.rejects(f.processFileIncludes('@escape-dir/external.txt', base), /Invalid file path/);
    assert.equal(await f.processFileIncludes('@internal.txt', base), 'inside content');
    assert.equal(await f.processFileIncludes('@inside.txt', path.join(root, 'selected-link')), 'inside content');
    await writeFile(path.join(base, 'nested.txt'), '@escape.txt'); await assert.rejects(f.processFileIncludes('@nested.txt', base), /Invalid file path/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Command include depth, no-match and generated text controls remain bounded', async () => {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'command-depth-'));
  try {
    const f = fixture(); await writeFile(path.join(root, 'a.txt'), '@b.txt'); await writeFile(path.join(root, 'b.txt'), '@a.txt');
    await assert.rejects(f.processFileIncludes('@a.txt', root), /Maximum include depth/);
    assert.equal(await f.processFileIncludes('plain text', root), 'plain text');
    assert.equal(await f.processBashCommands('prefix !echo text'), 'prefix !echo text'); assert.equal(f.calls.length, 0);
    await writeFile(path.join(root, '..notes'), 'valid local filename'); assert.equal(await f.processFileIncludes('@..notes', root), 'valid local filename');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Command original module expands each original argument placeholder once', () => {
  assert.equal(replaceArguments('$ARGUMENTS\n$1\n$2', [literal, '$1']), `${literal} $1\n${literal}\n$1`);
  assert.equal(replaceArguments('plain text', ['unused']), 'plain text');
});

test('Command duplicate lines execute once each and output cannot redirect later replacement', async () => {
  const f = fixture([{ stdout: '\n!echo same' }, { stdout: literal }, { stderr: 'stderr\u0000text' }]);
  assert.equal(await f.processBashCommands('before\n!echo same\n!echo same\n!echo third\nafter', { cwd: '/fixture/cwd', timeout: 123 }), `before\n\n!echo same\n${literal}\nstderrtext\nafter`);
  assert.equal(f.calls.length, 3); assert.equal(f.calls[0][2].cwd, '/fixture/cwd'); assert.equal(f.calls[0][2].timeout, 123);
});
