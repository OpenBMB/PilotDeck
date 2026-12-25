// Match repository-relative paths. Plugin commands, skill Markdown and resources
// are distribution inputs, even when their names resemble developer documents.
const moduleGuides = new Set([
  'apps/desktop/README.md', 'apps/desktop/resources/installer/README.md',
  'packages/config/README.md', 'packages/remote-worker/README.md',
  'scripts/README.md', 'tests/README.md', 'ui/README.md', 'ui/src/components/chat/tools/README.md',
]);

export const isDeveloperDoc = file => moduleGuides.has(file)
  || /^(docs\/|README[^/]*\.md$|CONTRIBUTING\.md$|AGENTS\.md$|\.github\/scripts\/[^/]+\.md$)/.test(file)
  || /^src\/(?:[\w-]+\/)?README\.md$/.test(file)
  || /^src\/runtime\/(?:terminal|workspace)\/README\.md$/.test(file);

export const isTestInput = file => /^(tests\/|ui\/e2e\/|ui\/server\/test-support\/|packages\/config\/tests\/)/.test(file)
  || /^(?:ui\/(?:server|src|shared)\/|apps\/desktop\/scripts\/|scripts\/lib\/).*\.(?:spec|test)\.[cm]?[jt]sx?$/.test(file);

// Apply only to first-party output. Third-party packages and skill payloads
// have separate installation and license requirements.
export function includeRuntimeEntry(path) {
  return !/^dist\/tests(?:\/|$)/.test(path)
    && path !== 'ui/server/test-support'
    && !isTestInput(path)
    && !/\.(?:map|d\.ts|tsbuildinfo)$/.test(path);
}
