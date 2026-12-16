import { posix } from 'node:path';
import { remoteWorkspaceFor } from '../../../src/runtime/workspace/SshWorkspace.js';
import { remoteGit, remoteFileFingerprint } from '../../../src/runtime/workspace/remoteGit.js';
import { resolveRegisteredProject } from './projectRegistration.js';
import { resolvePilotHome } from '../utils/pilotPaths.js';
import { parseGitStatus, gitStatusError } from '../utils/gitStatus.js';
import { getPilotDeckGateway } from '../pilotdeck-bridge.js';

/** Remote requests terminate here; no local Git/filesystem fallback is possible. */
export async function remoteGitRoutes(req, res, next, { generateCommitMessage } = {}) {
  const project = req.body?.project ?? req.query.project;
  if (typeof project !== 'string') return next();
  let release;
  try {
    const projectKey = await resolveRegisteredProject(project, resolvePilotHome(process.env));
    const workspace = remoteWorkspaceFor(projectKey, resolvePilotHome(process.env));
    if (!workspace) return next();
    release = workspace.connection.retain();
    const git = args => remoteGit(workspace, args);
    const file = () => {
      const input = req.query.file ?? req.body?.file;
      if (typeof input !== 'string' || !input || input.includes('\0') || posix.isAbsolute(input) || input.split('/').includes('..')) throw new Error('Invalid repository path.');
      return input;
    };
    if (req.method === 'POST' && req.path === '/generate-commit-message') {
      const { files, provider = 'pilotdeck' } = req.body;
      if (!generateCommitMessage || !Array.isArray(files) || !files.length || files.length > 100 || !['pilotdeck', 'claude', 'cursor'].includes(provider)) throw new Error('Invalid commit message request.');
      let diff = '';
      for (const path of files) {
        if (typeof path !== 'string' || path.includes('\0') || posix.isAbsolute(path) || path.split('/').includes('..')) throw new Error('Invalid repository path.');
        const result = await git(['--literal-pathspecs', 'diff', 'HEAD', '--', path]).catch(() => ({ stdout: '' }));
        diff += result.stdout || (await workspace.read(path)).bytes.toString('utf8').slice(0, 1000);
        if (diff.length > 100_000) break;
      }
      return res.json({ message: await generateCommitMessage(files, diff.slice(0, 100_000), provider, projectKey) });
    }
    if (req.method === 'POST') {
      const { project: _project, sessionId, ...input } = req.body;
      const operation = req.path === '/operation' ? input : { operation: 'legacy', legacyAction: req.path.slice(1), ...input, files: input.files ?? (input.file ? [input.file] : undefined) };
      return res.json(await (await getPilotDeckGateway()).manageCheckpoints({ projectKey, sessionKey: sessionId || 'git:management', action: 'git', repositoryOperation: operation }));
    }
    if (req.path === '/status') {
      try {
        const branch = await git(['symbolic-ref', '--short', 'HEAD']).then(r => r.stdout.trim(), () => 'HEAD');
        const repositoryRoot = (await git(['rev-parse', '--show-toplevel'])).stdout.trim();
        const entries = parseGitStatus((await git(['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=all'])).stdout);
        const hasCommits = await git(['rev-parse', '--verify', 'HEAD']).then(() => true, () => false);
        const indexTree = await git(['write-tree']).then(r => r.stdout.trim(), () => null);
        const fileFingerprints = {};
        for (let i = 0; i < entries.length; i += 8) for (const [path, version] of await Promise.all(entries.slice(i, i + 8).map(async e => [e.path, await remoteFileFingerprint(workspace, e.path)]))) fileFingerprints[path] = version;
        return res.json({ isRepository: true, branch, repositoryRoot, entries, hasCommits, indexTree, fileFingerprints,
          modified: entries.filter(e => !e.untracked && e.indexStatus !== 'A' && e.indexStatus !== 'D' && e.worktreeStatus !== 'D').map(e => e.path),
          added: entries.filter(e => e.indexStatus === 'A').map(e => e.path), deleted: entries.filter(e => e.indexStatus === 'D' || e.worktreeStatus === 'D').map(e => e.path), untracked: entries.filter(e => e.untracked).map(e => e.path) });
      } catch (error) { return res.json(gitStatusError(error)); }
    }
    if (['/review-diff', '/diff', '/file-with-diff'].includes(req.path)) {
      const path = file();
      const staged = req.query.side === 'staged';
      const status = (await git(['--literal-pathspecs', 'status', '--porcelain=v1', '-z', '--', path])).stdout;
      const current = await workspace.read(path).then(f => f.bytes.toString('utf8'), e => { if (/No such file|os error 2\b/.test(String(e))) return ''; throw e; });
      const diff = status.startsWith('??') && !staged ? current.split('\n').map(line => `+${line}`).join('\n') : (await git(['--literal-pathspecs', 'diff', ...(staged ? ['--cached'] : []), '--', path])).stdout;
      if (req.path === '/file-with-diff') { const original = await git(['show', `HEAD:${path}`]).then(r => r.stdout, () => ''); return res.json({ oldContent: original, currentContent: current, isDeleted: /D/.test(status.slice(0, 2)), isUntracked: status.startsWith('??') }); }
      return res.json({ diff });
    }
    if (req.path === '/branches') {
      const lines = (await git(['branch', '-a'])).stdout.split('\n').map(line => line.trim()).filter(line => line && !line.includes('->'));
      const localBranches = lines.filter(line => !line.startsWith('remotes/')).map(line => line.replace(/^\* /, ''));
      const remoteBranches = lines.filter(line => line.startsWith('remotes/')).map(line => line.replace(/^remotes\/[^/]+\//, '')).filter(line => !localBranches.includes(line));
      return res.json({ branches: [...new Set([...localBranches, ...remoteBranches])], localBranches, remoteBranches });
    }
    if (req.path === '/commits') {
      const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
      const log = await git(['log', `-${limit}`, '--format=%H%x00%h%x00%an%x00%aI%x00%s']);
      return res.json({ commits: log.stdout.trim().split('\n').filter(Boolean).map(line => { const [hash, shortHash, author, date, message] = line.split('\0'); return { hash, shortHash, author, date, message }; }) });
    }
    if (req.path === '/commit-diff') {
      const commit = req.query.commit;
      if (typeof commit !== 'string' || !/^[a-f0-9]{7,64}$/.test(commit)) throw new Error('Invalid commit.');
      return res.json({ diff: (await git(['show', '--format=', commit, '--'])).stdout });
    }
    if (req.path === '/remote-status') {
      const remotes = (await git(['remote'])).stdout.trim().split('\n').filter(Boolean);
      const branch = await git(['symbolic-ref', '--short', 'HEAD']).then(r => r.stdout.trim(), () => 'HEAD');
      const upstream = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']).then(r => r.stdout.trim(), () => null);
      const counts = upstream ? (await git(['rev-list', '--left-right', '--count', 'HEAD...@{upstream}'])).stdout.trim().split(/\s+/).map(Number) : [0, 0];
      return res.json({ hasRemote: remotes.length > 0, hasUpstream: !!upstream, remoteName: upstream?.split('/')[0] || remotes[0] || null, remotes, branch, remoteBranch: upstream, ahead: counts[0], behind: counts[1], isUpToDate: !!upstream && counts[0] === 0 && counts[1] === 0 });
    }
    return res.status(501).json({ error: 'This Git view is not available for remote projects.' });
  } catch (error) { return res.status(400).json({ error: error.message }); }
  finally { release?.(); }
}
