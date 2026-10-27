import { spawn as nativeSpawn, spawnSync as nativeSpawnSync, execFileSync as nativeExecFileSync } from 'node:child_process';
import { archivePath } from './W5-archive-inputs-20261026.mjs';
export * from 'node:child_process';

const optionsAt = options => options?.cwd ? { ...options, cwd: archivePath(options.cwd) } : options;
export const spawn = (command, args, options) => nativeSpawn(command, args, optionsAt(options));
export const spawnSync = (command, args, options) => nativeSpawnSync(command, args, optionsAt(options));
export function execFileSync(command, args, options) {
  if (!Array.isArray(args)) return nativeExecFileSync(command, optionsAt(args));
  return nativeExecFileSync(command, args, optionsAt(options));
}
