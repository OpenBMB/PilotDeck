import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Narrow only known inputs. Unrecognized desktop, build or runtime changes
// retain all targets, including when mixed with a platform-specific deletion.
const platforms = ['linux', 'macos', 'windows'];
const helperTests = new Set([
  'appearance', 'appearance-storage', 'benchmark-fixtures', 'create-release-manifest',
  'desktop-about', 'desktop-smoke-workflow', 'detect-release', 'notifications',
  'release-version', 'retry-release-build', 'set-ci-version', 'verify-release-assets',
  'workflow-boundaries',
].map(name => 'apps/desktop/scripts/' + name + '.test.mjs'));
const checksOnly = file => helperTests.has(file)
  || /^scripts\/(audit-ui-reachability|benchmark-session-list|benchmark-startup|smoke-llm-center-protocols)\.mjs$/.test(file)
  || /^scripts\/lib\/[^/]+\.test\.mjs$/.test(file);

function nativeTargets(file) {
  if (documentation(file) || checksOnly(file)) return [];
  const workflow = /^\.github\/workflows\/desktop-(?:package-)?(linux|macos|windows)\.yml$/.exec(file);
  if (workflow) return [workflow[1]];
  // These inputs execute against the installed interpreter on every target.
  if (file === 'src/runtime/pythonRuntime.ts' || file === 'tests/runtime/python-native.spec.ts'
    || file.startsWith('tests/runtime/fixtures/python-')) return platforms;
  if (file.startsWith('apps/desktop/')) {
    const path = file.slice('apps/desktop/'.length);
    if (/^resources\/(installer\/|installer[^/]*\.nsh$|PilotDeck\.VisualElementsManifest\.xml$)/.test(path)
      || /^scripts\/(windows-signing\.|setup-cloud-signing\.ps1$|verify-windows-|verify-installer|prepare-windows-installer\.|check-windows-build-host\.)/.test(path)
      || path === 'scripts/verify-update-download.cjs') return ['windows'];
    if (path === 'resources/entitlements.mac.plist'
      || /^scripts\/(macos-signing[/.]|verify-mac-permission-probe\.)/.test(path)) return ['macos'];
    if (path.startsWith('resources/rpm-')
      || /^scripts\/(run-linux-|verify-linux-|verify-rpm-|normalize-linux-|check-linux-build-host\.|install-rpm-build-deps\.)/.test(path)) return ['linux'];
    if (path === 'scripts/verify-differential-update.cjs') return ['macos', 'windows'];
    return platforms;
  }
  if (/^(packages\/|resources\/|skills\/|scripts\/|\.github\/workflows\/(remote-worker\.yml$|desktop-|release(?:-retry)?\.yml$))/.test(file)
    || dependencyInput(file)
    || /^ui\/(vite\.config\.|shared\/releaseArtifacts\.|server\/(supervisedBootstrap|webRuntimeSupervisor|services\/(runtimeCoordination|computerUse|updateRuntime)))/.test(file)) return platforms;
  return [];
}

export function needsNativePackaging(files) {
  return files.some(file => nativeTargets(file).length > 0);
}

const dependencyInput = file => /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig\.json|\.npmrc|ui\/package\.json)$/.test(file);
const sharedAppearance = file => /^apps\/desktop\/src\/(lightAppearance|interfacePreferences|appearance|startupPresentation|startupStyle|brand)\./.test(file);
const routingInput = file => /^apps\/desktop\/scripts\/classify-ci-changes(?:\.test)?\.mjs$/.test(file);
const documentation = file => /^(docs\/|README[^/]*\.md$|CONTRIBUTING\.md$|AGENTS\.md$)/.test(file)
  || ['apps/desktop/README.md', 'ui/README.md', 'src/README.md'].includes(file)
  || /^\.github\/scripts\/[^/]+\.md$/.test(file);

/** Select execution boundaries, not individual tests; relevant suites stay intact. */
export function classifyCiChanges(files) {
  const changed = files.filter(file => file && !documentation(file));
  const shared = changed.some(file => dependencyInput(file) || routingInput(file) || file.startsWith('packages/'));
  const webWorkflow = changed.includes('.github/workflows/web-regression.yml');
  const targets = new Set(changed.flatMap(nativeTargets));
  return {
    packaging: targets.size > 0,
    linux: targets.has('linux'),
    macos: targets.has('macos'),
    windows: targets.has('windows'),
    python_runtime: shared || changed.includes('tests/runtime/python-runtime.spec.ts'),
    checks: shared || changed.includes('tests/app-icons.spec.mjs') || targets.size > 0 || changed.some(checksOnly) || changed.some(file => /^ui\/(server\/services\/(desktop|jsonReleaseProvider)|shared\/(releaseArtifacts|desktopUpdate))/.test(file)),
    checkpoints: shared || changed.some(file => /^(src\/|tests\/|packages\/|scripts\/|ui\/(server\/|shared\/))/.test(file)
      || /^ui\/src\/(components\/(chat-review\/|settings\/view\/computerUse\/)|utils\/workspaceFileMention\.)/.test(file)
      || /^apps\/desktop\/(src\/computerUse|scripts\/computer-use)/.test(file)
      || file === 'ui/scripts/fix-node-pty.js' || file === '.github/workflows/desktop-smoke.yml'),
    web: shared || webWorkflow || changed.some(file => /^(ui\/|src\/|tests\/|packages\/|scripts\/|skills\/|resources\/)/.test(file) || sharedAppearance(file)),
    browser: shared || webWorkflow || changed.some(file => /^ui\/(src\/|e2e\/|shared\/|vite\.config\.)/.test(file) || sharedAppearance(file)),
    docker: shared || webWorkflow || changed.some(file => /^(Dockerfile|\.dockerignore|docker-entrypoint\.sh|docker-compose[^/]*|compose[^/]*)$/.test(file)
      || /^(src\/|packages\/|scripts\/|skills\/|resources\/|ui\/(server\/|shared\/|scripts\/|vite\.config\.))/.test(file)
      || sharedAppearance(file) || file === '.github/workflows/docker-build.yml'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, head] = process.argv.slice(2);
  if (!base || !head || !/^[a-f0-9]{40}$/.test(base) || !/^[a-f0-9]{40}$/.test(head)) throw new Error('Expected base and head commit SHAs');
  // Include both sides of renames and compare the PR's actual merge-base.
  const files = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', `${base}...${head}`], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const scopes = classifyCiChanges(files);
  console.log(JSON.stringify(scopes));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(scopes).map(([name, value]) => `${name}=${value}\n`).join(''));
}
