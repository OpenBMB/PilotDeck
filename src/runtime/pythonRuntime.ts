import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { delimiter, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { PilotDeckMcpServerSpec } from '../mcp/protocol/types.js';

/** Public, secret-free capabilities of the executing Gateway host. */
export type PythonRuntimeStatus = {
  enabled: boolean;
  state: 'disabled' | 'ready' | 'unavailable' | 'external' | 'available' | 'initializing';
  reason?: 'not-installed' | 'initialization-failed' | 'active-virtualenv';
  version?: string;
  executable?: string;
  environment?: string;
  packages?: Readonly<Record<string, string>>;
};
export type PythonRuntimeSnapshot = { readonly env: NodeJS.ProcessEnv; readonly status: Readonly<PythonRuntimeStatus> };
export type PythonRuntimeStatusInput = { initialize?: boolean };
type Manifest = { schemaVersion: number; id: string; platform: string; arch: string; version: string; python: string; uv: string; packages: Record<string, string>; modules: string[] };
type Run = (command: string, args: string[], env: NodeJS.ProcessEnv, signal: AbortSignal) => Promise<string>;
type Phase = 'create' | 'imports' | 'identity';
const COMMAND_TIMEOUT_MS = 60_000;
const WINDOWS_IMPORT_TIMEOUT_MS = 180_000;
const exec = promisify(execFile);
const run: Run = async (command, args, env, signal) => {
  const pending = exec(command, args, { env, windowsHide: true, signal, maxBuffer: 1024 * 1024 });
  // Abort rejects execFile before the process has necessarily released its venv.
  const closed = new Promise<void>(resolve => pending.child.once('close', () => resolve()));
  try { return (await pending).stdout; }
  catch (error) {
    if (signal.aborted && error instanceof Error && error.name === 'AbortError') {
      await closed;
      Object.assign(error, { killed: pending.child.killed, signal: pending.child.signalCode });
    }
    throw error;
  }
};

// Never log the command, environment, paths or arbitrary output from imported code.
function failureDetails(error: unknown) {
  const { code, signal, killed, stderr } = (error ?? {}) as { code?: unknown; signal?: unknown; killed?: unknown; stderr?: unknown };
  const output = typeof stderr === 'string' ? stderr : '';
  return {
    code: typeof code === 'number' || (typeof code === 'string' && /^[A-Z0-9_]+$/.test(code)) ? code : null,
    signal: typeof signal === 'string' && /^SIG[A-Z]+$/.test(signal) ? signal : null,
    killed: killed === true,
    category: /DLL load failed/i.test(output) ? 'DLL load failed'
      : output.match(/^(?:ModuleNotFoundError|ImportError|OSError|RuntimeError|SyntaxError)(?=:)/m)?.[0],
  };
}
const exists = async (path: string) => access(path).then(() => true, () => false);
const BACKGROUND_RETRY_DELAY_MS = 60_000;

/** OpenBLAS #6011: some Linux guests report generic Arm, SME and no SVE.
 * The bundled kernels otherwise select ARMV9SME and fault during import. */
export function needsArmv8Blas(cpuInfo: string): boolean {
  const features = /^Features\s*:\s*(.*)$/mi.exec(cpuInfo)?.[1]?.split(/\s+/) ?? [];
  return /^CPU implementer\s*:\s*0x41$/mi.test(cpuInfo)
    && /^CPU part\s*:\s*0x000$/mi.test(cpuInfo)
    && features.includes('sme') && !features.includes('sve');
}
const getEnv = (env: NodeJS.ProcessEnv, name: string) => env[Object.keys(env).find(key => key.toUpperCase() === name) ?? name];
function setEnv(env: NodeJS.ProcessEnv, name: string, value?: string) {
  for (const key of Object.keys(env)) if (key.toUpperCase() === name) delete env[key];
  if (value !== undefined) env[name] = value;
}
function child(root: string, path: string): string {
  if (typeof path !== 'string') throw new Error('Missing Python executable');
  const full = resolve(root, path), rel = relative(resolve(root), full);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Invalid Python runtime path');
  return full;
}
function snapshot(env: NodeJS.ProcessEnv, status: PythonRuntimeStatus): PythonRuntimeSnapshot {
  if (status.packages) Object.freeze(status.packages);
  return Object.freeze({ env: Object.freeze({ ...env }), status: Object.freeze(status) });
}

/** Owns only versioned user environments. Never modifies process.env or the application payload. */
export class PythonRuntimeManager {
  private ready?: Promise<PythonRuntimeSnapshot>;
  private status?: Readonly<PythonRuntimeStatus>;
  private retryAfter = 0;
  private baseFiles: string[] = [];
  private readonly env: NodeJS.ProcessEnv;
  private readonly home: string;
  constructor(private readonly options: {
    pilotHome: string;
    env: NodeJS.ProcessEnv;
    onError?: (error: unknown) => void;
    onDiagnostic?: (message: string) => void;
    /** @internal Native process seam for regression tests. */
    run?: Run;
  }) {
    this.env = { ...options.env };
    this.home = resolve(options.pilotHome);
  }
  /** Settings reads metadata without creating a venv or importing every library. */
  async inspect(enabled = true): Promise<Readonly<PythonRuntimeStatus>> {
    if (!enabled || getEnv(this.env, 'VIRTUAL_ENV') || !this.env.PILOTDECK_PYTHON_ROOT) return (await this.resolve(enabled)).status;
    const status = this.status;
    if (status) {
      if (status.state !== 'ready' || (await Promise.all([status.executable!, ...this.baseFiles].map(exists))).every(Boolean)) return status;
      return { enabled: true, state: 'unavailable', reason: 'not-installed' };
    }
    if (this.ready) return { enabled: true, state: 'initializing' };
    try {
      const { manifest, basePython } = await this.installation();
      return { enabled: true, state: 'available', version: manifest.version, executable: basePython, packages: { ...manifest.packages } };
    } catch { return { enabled: true, state: 'unavailable', reason: 'not-installed' }; }
  }
  /** Process launchers join verification. Chat preparation can use a pending snapshot. */
  async resolve(enabled = true, options: { wait?: boolean } = {}): Promise<PythonRuntimeSnapshot> {
    const initializing = () => snapshot(this.env, { enabled: true, state: 'initializing' });
    if (!enabled) return snapshot(this.env, { enabled: false, state: 'disabled' });
    // An explicitly activated environment belongs to the caller. Do not silently replace it.
    if (getEnv(this.env, 'VIRTUAL_ENV')) return snapshot(this.env, { enabled: true, state: 'external', reason: 'active-virtualenv' });
    if (!this.env.PILOTDECK_PYTHON_ROOT) return snapshot(this.env, { enabled: true, state: 'unavailable', reason: 'not-installed' });
    if (this.ready) {
      const pending = this.ready;
      if (!this.status) return options.wait === false ? initializing() : pending;
      const cached = await pending;
      if (cached.status.executable && (await Promise.all([cached.status.executable, ...this.baseFiles].map(exists))).every(Boolean)) return cached;
      if (this.ready !== pending) return this.resolve(enabled, options);
      this.ready = undefined;
      this.status = undefined;
    }
    if (!this.ready) {
      // Only background requests back off. A full Settings check can verify a repair immediately.
      if (options.wait === false && this.status?.state === 'unavailable' && Date.now() < this.retryAfter) {
        return snapshot(this.env, this.status);
      }
      this.status = undefined;
      this.ready = this.prepare().catch(error => {
        this.options.onError?.(error);
        return snapshot(this.env, { enabled: true, state: 'unavailable', reason: 'initialization-failed' });
      }).then(result => {
        this.status = result.status;
        if (this.status.state !== 'ready') {
          this.retryAfter = Date.now() + BACKGROUND_RETRY_DELAY_MS;
          this.ready = undefined;
        }
        return result;
      });
    }
    return options.wait === false ? initializing() : this.ready;
  }
  private async installation(): Promise<{ root: string; manifest: Manifest; basePython: string; uv: string }> {
    const root = resolve(this.env.PILOTDECK_PYTHON_ROOT!);
    const manifest: Manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
    if (manifest.schemaVersion !== 1 || !/^[a-f0-9]{64}$/.test(manifest.id) || !/^3\.12\.\d+$/.test(manifest.version)
      || manifest.platform !== process.platform || manifest.arch !== process.arch || !Array.isArray(manifest.modules)
      || !manifest.modules.length || manifest.modules.some(m => typeof m !== 'string')
      || !manifest.packages || typeof manifest.packages !== 'object' || Array.isArray(manifest.packages)
      || !Object.keys(manifest.packages).length || Object.values(manifest.packages).some(v => typeof v !== 'string')) throw new Error('Invalid Python manifest');
    const basePython = child(root, manifest.python), uv = child(root, manifest.uv);
    await Promise.all([access(basePython), access(uv)]);
    return { root, manifest, basePython, uv };
  }
  private async execute(phase: Phase, command: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> {
    // A first Windows scan of the bundled libraries can exceed a minute. A retry
    // reuses the same venv and warm files without publishing an unchecked runtime.
    const imports = phase === 'imports';
    for (let attempt = 1; ; attempt++) {
      const timeoutMs = imports && process.platform === 'win32' && attempt === 1 ? WINDOWS_IMPORT_TIMEOUT_MS : COMMAND_TIMEOUT_MS;
      const deadline = AbortSignal.timeout(timeoutMs);
      const start = performance.now();
      const timing = () => ({ phase, attempt, timeoutMs, elapsedMs: Math.round(performance.now() - start) });
      try {
        const output = await (this.options.run ?? run)(command, args, env, deadline);
        this.options.onDiagnostic?.(JSON.stringify({ ...timing(), result: 'ok' }));
        return output;
      } catch (error) {
        const timedOut = deadline.aborted && error instanceof Error && error.name === 'AbortError';
        const retry = imports && timedOut && attempt === 1;
        const detail = JSON.stringify({ ...timing(), ...failureDetails(error), timedOut, retry });
        if (!retry) throw new Error(detail);
        this.options.onDiagnostic?.(detail);
      }
    }
  }
  private async prepare(): Promise<PythonRuntimeSnapshot> {
    const { root, manifest, basePython, uv } = await this.installation();
    this.baseFiles = [basePython, uv];
    // Relocatable activation scripts permit atomic publication without a persistent lock.
    const key = createHash('sha256').update('uv-relocatable-v1').update(root).update(manifest.id).digest('hex').slice(0, 24);
    const parent = join(this.home, 'runtimes', 'python');
    const environment = join(parent, key);
    const bin = join(environment, process.platform === 'win32' ? 'Scripts' : 'bin');
    const executable = join(bin, process.platform === 'win32' ? 'python.exe' : 'python');
    const marker = join(environment, '.pilotdeck-ready');
    const env = { ...this.env };
    if (process.platform === 'linux' && process.arch === 'arm64' && env.OPENBLAS_CORETYPE === undefined
      && needsArmv8Blas(await readFile('/proc/cpuinfo', 'utf8').catch(() => ''))) {
      env.OPENBLAS_CORETYPE = 'ARMV8';
    }
    for (const key of ['PYTHONHOME', 'PYTHONPATH', 'UV_SYSTEM_PYTHON']) setEnv(env, key);
    setEnv(env, 'PATH', [bin, dirname(uv), getEnv(this.env, 'PATH')].filter(Boolean).join(delimiter));
    setEnv(env, 'VIRTUAL_ENV', environment);
    setEnv(env, 'UV_PYTHON', executable);
    setEnv(env, 'UV_PYTHON_DOWNLOADS', 'never');
    setEnv(env, 'UV_CACHE_DIR', join(this.home, 'cache', 'uv'));
    setEnv(env, 'PYTHONNOUSERSITE', '1');
    setEnv(env, 'PYTHONDONTWRITEBYTECODE', '1');
    setEnv(env, 'PYTHONUTF8', '1');
    if (!env.MPLCONFIGDIR) env.MPLCONFIGDIR = join(this.home, 'cache', 'matplotlib');
    if (!env.MPLBACKEND) env.MPLBACKEND = 'Agg';
    await mkdir(parent, { recursive: true });
    let verifiedPublication = false;
    if (!(await exists(marker))) {
      const staging = await mkdtemp(join(parent, `${key}-staging-`));
      try {
        const creationEnv = { ...env };
        for (const key of Object.keys(creationEnv)) if (key.toUpperCase().startsWith('UV_VENV_')) delete creationEnv[key];
        await this.execute('create', uv, ['venv', '--no-config', '--offline', '--no-python-downloads', '--python', basePython,
          '--system-site-packages', '--relocatable', staging], creationEnv);
        const stagedBin = join(staging, process.platform === 'win32' ? 'Scripts' : 'bin');
        const stagedPython = join(stagedBin, process.platform === 'win32' ? 'python.exe' : 'python');
        if (process.platform === 'win32') await copyFile(stagedPython, join(stagedBin, 'python3.exe'));
        await this.probe(stagedPython, env, manifest);
        await writeFile(join(staging, '.pilotdeck-ready'), manifest.id);
        try {
          await rename(staging, environment);
          verifiedPublication = true;
        }
        catch (error) {
          // A concurrent Gateway can win publication. Never replace a completed
          // environment: it may contain user packages or serve running tasks.
          if (await readFile(marker, 'utf8').catch(() => '') !== manifest.id) throw error;
        }
      } finally {
        await rm(child(parent, relative(parent, staging)), { recursive: true, force: true });
      }
    }
    // The published environment already passed the full import probe in
    // staging. Recheck relocation identity without importing heavy libraries
    // a second time on the first turn. Existing or concurrently published
    // environments still need the full check before they can be advertised.
    await this.probe(executable, env, manifest, !verifiedPublication);
    return snapshot(env, { enabled: true, state: 'ready', version: manifest.version, executable, environment, packages: { ...manifest.packages } });
  }
  private async probe(executable: string, env: NodeJS.ProcessEnv, manifest: Manifest, importModules = true): Promise<void> {
    const identity = JSON.parse(await this.execute(importModules ? 'imports' : 'identity', executable, ['-I', '-B', '-c',
      `import json,sys,platform; ${importModules ? `import importlib,ssl,sqlite3,pip; modules=json.loads(${JSON.stringify(JSON.stringify(manifest.modules))}); [importlib.import_module(m) for m in modules]; ` : ''}print(json.dumps({"version":platform.python_version(),"prefix":sys.prefix}))`], env));
    if (identity.version !== manifest.version || await realpath(identity.prefix) !== await realpath(dirname(dirname(executable)))) throw new Error('Python environment mismatch');
  }
}

export function inheritsPythonEnvironment(spec: PilotDeckMcpServerSpec): boolean {
  return spec.transport === 'stdio' && !isAbsolute(spec.command) && !/[\\/]/.test(spec.command)
    && !Object.keys(spec.env ?? {}).some(key => ['PATH', 'VIRTUAL_ENV', 'PYTHONHOME', 'PYTHONPATH', 'UV_PYTHON'].includes(key.toUpperCase()));
}

/** The MCP SDK intentionally inherits few variables; carry only the Python capability. */
export function withPythonMcpEnvironment(spec: PilotDeckMcpServerSpec, runtime: PythonRuntimeSnapshot): PilotDeckMcpServerSpec {
  if (spec.transport !== 'stdio' || runtime.status.state !== 'ready') return spec;
  if (!inheritsPythonEnvironment(spec)) return spec;
  const inherited: Record<string, string> = {};
  for (const name of ['PATH', 'VIRTUAL_ENV', 'UV_PYTHON', 'UV_PYTHON_DOWNLOADS', 'UV_CACHE_DIR', 'PYTHONNOUSERSITE', 'PYTHONDONTWRITEBYTECODE', 'PYTHONUTF8', 'MPLCONFIGDIR', 'MPLBACKEND', 'OPENBLAS_CORETYPE']) {
    const value = getEnv(runtime.env, name);
    if (value !== undefined) inherited[name] = value;
  }
  return { ...spec, env: { ...inherited, ...spec.env } };
}

export function pythonRuntimeContext(status?: PythonRuntimeStatus): string {
  if (!status) return '';
  if (status.state === 'disabled') return 'Bundled Python is disabled for this turn. Do not assume the bundled interpreter or libraries are available; explicitly selected project/system interpreters may still be used.';
  if (status.state === 'external') return 'An explicitly activated virtual environment is in use. Bundled Python does not override it. Inspect that environment before relying on Python libraries.';
  if (status.state === 'initializing') return 'Bundled Python is being verified. Shell commands wait for the check before launching. Do not assume specific libraries are installed yet.';
  if (status.state !== 'ready') return 'Bundled Python is unavailable on the executing host. Inspect available project/system interpreters before running Python; do not claim bundled libraries are installed.';
  return [
    `Bundled Python ${status.version} is ready on the executing host for this turn.`,
    `Interpreter: ${JSON.stringify(status.executable)}. Managed writable environment: ${JSON.stringify(status.environment)}.`,
    'Use the bash tool to run Python. python and python3 resolve to this environment; uv and uvx are on PATH. Quote paths containing spaces.',
    `Bundled base libraries: ${Object.entries(status.packages ?? {}).map(([name, version]) => `${name}==${version}`).join(', ')}.`,
    'User-installed packages may override base versions; inspect importlib.metadata when an exact version matters. For headless plotting, save figures using a noninteractive backend such as Agg.',
    'For additional packages use python -m pip install or uv pip install in this managed environment. Do not modify the application base interpreter. Explicit project virtual environments take precedence when selected. Python does not imply external programs such as LibreOffice or Poppler are installed.',
    'This environment is fixed for the current turn and its tasks; a settings change applies to later turns.',
  ].join('\n');
}
