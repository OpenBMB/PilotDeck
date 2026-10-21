#!/usr/bin/env node
/**
 * Generate the browser-side static module entrypoint from one PilotDeck
 * profile. Only selected module files are imported by the generated output;
 * disabled implementations therefore do not enter the build. Compatible
 * unknown implementations reuse the slot's public adapter unless a profile
 * selects an explicit frontendModule key.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { resolveFrontendProfile } from './frontend-profile.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultOutput = resolve(root, 'ui/src/composition/generated/frontend-modules.ts');

const SLOT_ORDER = ['agentLoop', 'skills', 'tools', 'context', 'modelProvider', 'sop', 'knowledge'];
const DEFAULT_FRONTEND = {
  agentLoop: 'pilotdeck.chat',
  skills: 'pilotdeck.skills',
  tools: 'pilotdeck.tools',
  context: 'pilotdeck.context',
  modelProvider: 'pilotdeck.model',
  sop: 'staffdeck.sop',
  knowledge: 'knowledge-core',
};
const IMPLEMENTATION_FRONTENDS = {
  'staffdeck.portable-sop': 'staffdeck.sop',
  'staffdeck.knowledge': 'staffdeck.knowledge',
  'knowledge-core': 'knowledge-core',
};
const MODULE_SOURCES = {
  'pilotdeck.chat': 'modules/pilotdeck-chat',
  'pilotdeck.skills': 'modules/pilotdeck-skills',
  'pilotdeck.tools': 'modules/pilotdeck-tools',
  'pilotdeck.context': 'modules/pilotdeck-context',
  'pilotdeck.model': 'modules/pilotdeck-model',
  'staffdeck.sop': 'modules/staffdeck-sop',
  'knowledge-core': 'modules/knowledge-core',
  'staffdeck.knowledge': 'modules/staffdeck-knowledge',
  'pilotdeck.sop': 'modules/pilotdeck-sop',
  'fixture.knowledge-search': 'modules/fixture-knowledge-search',
  'agent.routing': 'modules/agent-routing',
  'agent.resident': 'modules/agent-resident',
  'agent.scheduling': 'modules/agent-scheduling',
  'channels.integrations': 'modules/channels-integrations',
  'model.providers': 'modules/model-providers',
  'agent.model-selection': 'modules/agent-model-selection',
  'tools.search': 'modules/tools-search',
  'tools.mcp': 'modules/tools-mcp',
  'context.memory': 'modules/context-memory',
  'workspace.office-preview': 'modules/workspace-office-preview',
  'system.advanced': 'modules/system-advanced',
  'system.appearance': 'modules/system-appearance',
  'system.privacy': 'modules/system-privacy',
  'tools.permissions': 'modules/tools-permissions',
  'system.telemetry': 'modules/system-telemetry',
  'system.updates': 'modules/system-updates',
  'host.preferences': 'modules/host-preferences',
  'chat.preferences': 'modules/chat-preferences',
  'workspace.editor-preferences': 'modules/workspace-editor-preferences',
};

// Project binding can replace the disabled SOP/Knowledge slots after the
// static profile has been generated. Include the public fallback adapters only
// in builds that explicitly enable that runtime mode.
const PROJECT_BINDING_FRONTENDS = ['staffdeck.sop', 'staffdeck.knowledge', 'knowledge-core', 'pilotdeck.sop'];

const LEGACY_BUSINESS_MODULES = [
  'agent.routing', 'agent.resident', 'agent.scheduling', 'channels.integrations',
  'model.providers', 'agent.model-selection',
  'tools.search', 'tools.mcp', 'context.memory',
  'workspace.office-preview',
  'system.advanced',
  'system.appearance',
  'tools.permissions', 'system.telemetry',
  'system.updates',
  'host.preferences', 'chat.preferences', 'workspace.editor-preferences',
];

// Route ownership remains declarative even when a capability is omitted. This
// lets the shell show its generic unavailable state without importing a
// feature implementation to discover its route.
const BUSINESS_ROUTE_PATHS = {
  'agent.resident': ['/always-on'],
  'agent.scheduling': ['/cron'],
  'context.memory': ['/memory'],
};

export function selectFrontendModules(profile) {
  const bindings = resolveBindings(profile?.modules);
  const selected = [];
  for (const slot of SLOT_ORDER) {
    const binding = bindings[slot];
    if (binding?.enabled === false) continue;
    if (slot === 'sop' && binding?.contract === 'sop.lifecycle/v4') continue;
    // External implementations still use the slot's public browser adapter
    // unless the profile explicitly selects a frontend module. The frontend
    // does not need to know the deployment owner's implementation id.
    const requestedId = binding?.frontendModule
      ?? (slot === 'sop' && binding?.hostAdapter === 'pilotdeck' ? 'pilotdeck.sop' : undefined)
      ?? IMPLEMENTATION_FRONTENDS[binding?.implementationId]
      ?? DEFAULT_FRONTEND[slot];
    const id = slot === 'knowledge' && binding?.contract === 'staffdeck.knowledge/v1' && !binding?.frontendModule
      ? 'staffdeck.knowledge' : requestedId;
    if (!id || !MODULE_SOURCES[id]) {
      throw new Error(`No registered frontend implementation for ${slot}${binding?.implementationId ? ` (${binding.implementationId})` : ''}.`);
    }
    selected.push({ slot, id, binding });
  }
  return selected;
}

export function selectBusinessFrontendModules(profile) {
  const configured = profile?.frontend?.businessModules;
  const bindings = configured === undefined
    ? Object.fromEntries(LEGACY_BUSINESS_MODULES.map((id) => [id, { enabled: true }]))
    : configured;
  if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings)) {
    throw new Error('frontend.businessModules must be an object.');
  }
  const selected = [];
  for (const [businessModuleId, binding] of Object.entries(bindings)) {
    if (binding?.enabled === false) continue;
    const id = binding?.frontendModule ?? businessModuleId;
    if (!MODULE_SOURCES[id]) {
      throw new Error(`No registered frontend business implementation for ${businessModuleId}${binding?.frontendModule ? ` (${binding.frontendModule})` : ''}.`);
    }
    selected.push({ businessModuleId, id, binding: { enabled: true, ...(binding?.frontendModule ? { frontendModule: binding.frontendModule } : {}) } });
  }
  return selected;
}

export function renderGeneratedEntrypoint(profile, outputPath = defaultOutput, compositionRoot = resolve(root, 'ui/src/composition')) {
  const selected = selectFrontendModules(profile);
  const businessSelected = selectBusinessFrontendModules(profile);
  const projectBindingSelected = process.env.STAFFDECK_PROJECT_BINDING_ENABLED === 'true'
    ? PROJECT_BINDING_FRONTENDS
      .filter((id) => !selected.some((item) => item.id === id))
      .map((id) => ({ id }))
    : [];
  const allSelected = [...selected, ...businessSelected, ...projectBindingSelected];
  const outputDir = dirname(outputPath);
  const imports = allSelected.map(({ id }, index) => {
    const importPath = relative(outputDir, resolve(compositionRoot, MODULE_SOURCES[id])).replaceAll('\\', '/');
    const normalized = importPath.startsWith('.') ? importPath : `./${importPath}`;
    return `import module${index} from '${normalized}';`;
  });
  const modules = [
    ...selected.map((item, index) => `  Object.assign({ slot: '${item.slot}' }, module${index}),`),
    ...businessSelected.map((item, index) => `  module${selected.length + index},`),
  ].join('\n');
  const projectBindingModules = projectBindingSelected.map((item, index) =>
    `  module${selected.length + businessSelected.length + index},`,
  ).join('\n');
  const projectBindingBlock = projectBindingModules ? `[\n${projectBindingModules}\n]` : '[]';
  // Preserve every resolved binding, including explicit enabled:false slots.
  // Dropping disabled bindings would make the browser-side defaults silently
  // re-enable Skills after a normal build.
  const profileJson = JSON.stringify({
    modules: Object.fromEntries(Object.entries(resolveBindings(profile?.modules)).map(([slot, binding]) => [slot, frontendBinding(binding)])),
    frontend: { businessModules: Object.fromEntries(businessSelected.map((item) => [item.businessModuleId, item.binding])) },
  }, null, 2);
  const businessPaths = JSON.stringify(
    businessSelected.flatMap(({ businessModuleId }) => BUSINESS_ROUTE_PATHS[businessModuleId] ?? []),
    null,
    2,
  );
  const businessRoutePaths = JSON.stringify(Object.values(BUSINESS_ROUTE_PATHS).flat(), null, 2);
  return `// Generated by scripts/generate-frontend-modules.mjs. Do not edit.\n${imports.join('\n')}\n\nexport const generatedFrontendModules = [\n${modules}\n] as const;\n\nexport const generatedProjectBindingFrontendModules = ${projectBindingBlock} as const;\n\nexport const generatedBusinessPaths = ${businessPaths} as const;\n\nexport const generatedBusinessRoutePaths = ${businessRoutePaths} as const;\n\nexport const generatedFrontendProfile = ${profileJson} as const;\n`;
}

function frontendBinding(binding) {
  const fields = ['enabled', 'provider', 'implementationId', 'frontendModule', 'contract', 'transport', 'methods', 'hostAdapter'];
  const result = Object.fromEntries(fields.filter((field) => binding?.[field] !== undefined).map((field) => [field, binding[field]]));
  if (binding?.management && typeof binding.management === 'object' && !Array.isArray(binding.management)) {
    const management = binding.management;
    result.management = Object.fromEntries(['enabled', 'methods', 'agentId']
      .filter((field) => management[field] !== undefined)
      .map((field) => [field, management[field]]));
  }
  return result;
}

export async function generateFrontendModules({ profilePath, outputPath = defaultOutput } = {}) {
  const resolvedProfilePath = profilePath ?? resolveFrontendProfile().path;
  const profile = parse(await readFile(resolvedProfilePath, 'utf8'));
  const source = renderGeneratedEntrypoint(profile, outputPath);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, source, 'utf8');
  return { outputPath, profilePath: resolvedProfilePath };
}

function resolveBindings(modules = {}) {
  return Object.fromEntries(SLOT_ORDER.map((slot) => [slot, modules[slot] ?? (
    slot === 'sop' || slot === 'knowledge'
      ? { enabled: false }
      : { enabled: true, provider: 'pilotdeck' }
  )]));
}

function parseArgs(argv) {
  const args = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value.startsWith('--')) continue;
    args.set(value.slice(2), argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[++index] : true);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const requestedProfile = args.get('profile');
  const profilePath = requestedProfile
    ? resolve(root, String(requestedProfile))
    : resolveFrontendProfile().path;
  const outputPath = resolve(root, String(args.get('out') || defaultOutput));
  const result = await generateFrontendModules({ profilePath, outputPath });
  process.stdout.write(`${result.outputPath}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
