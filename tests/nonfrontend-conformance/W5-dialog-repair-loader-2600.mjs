import './W5-archive-inputs-20261026.mjs';
import { registerHooks } from 'node:module';

const prior = 'file:///Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen617-a/src/gateway/user-dialog/';
const next = 'file:///Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen626-a/src/gateway/user-dialog/';
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith(prior) ? next + specifier.slice(prior.length) : specifier, context);
} });
