import { registerWindowsNotifications, TOAST_ACTIVATOR_CLSID } from './windowsNotifications';
import { installRendererRecovery } from "./rendererRecovery";
import { commandEnabled, emptyMenuState, normalizeMenuState, type DesktopCommand } from "./desktopCommands";
import { isRendererEditingShortcut, nativeOverlayColor, windowChromeOptions, windowPalette, WINDOWS_CAPTION_HEIGHT } from "./windowChrome";
import { desktopAboutInfo, desktopAboutInformation, presentDesktopAbout } from "./desktopAbout";
import { WindowsCaptionMenu, type CaptionMenuRequest } from "./windowsCaptionMenu";
import { buildApplicationMenu } from "./applicationMenu";
import { createDesktopTray } from "./desktopTray";
import { createDesktopCompanion } from "./desktopCompanion";
import { createDesktopLifecycle } from "./desktopLifecycle";
import { RuntimeProcessDiagnostics, runtimeReportArguments } from './runtimeDiagnostics';
import { desktopInstallationRoot, withRuntimeCommandPath } from './runtimeEnvironment';
import { findFreePort } from './startupNetwork';
import { waitForPortOrProcessExit } from './runtimeReadiness';
import { createRuntimeLogWriter, normalizeLogRetentionDays, redactDiagnostic, registerDiagnosticSecrets, setRuntimeLogRetention, type RuntimeLogWriter } from '@pilotdeck/config';
import { startupProgress } from './startupPresentation';
import { exportRuntimeLogs } from './runtimeLogExport';
import { createDesktopUninstaller } from './desktopUninstall';
import { badgeBitmap, createDesktopNotifications, nativeNotificationOptions } from './notifications';
import { normalizeAppearance, renderLoadingHtml, startupText, type DesktopAppearance } from "./appearance";
import { readDeviceFile, writeDeviceFile } from './deviceStorage';
import { normalizeLayout } from './layoutPreferences';
import { prepareWindow } from './windowState';
import { saveAppearancePatch, appearanceImagePath, writeAppearanceImage } from './appearanceStorage';
import { createFilePicker } from './filePicker';
import { createSshIdentityPicker } from './sshIdentityPicker';
import { openDesktopDirectory } from './openDirectory';
import { ComputerUseController } from './computerUse';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, Tray, nativeImage, powerMonitor, nativeTheme, clipboard, screen, Notification } from "electron";
import { DebUpdater, MacUpdater, NsisUpdater, RpmUpdater } from "electron-updater";
import { installUpdateDownloadControl } from "./updateDownload";
import { createUpdateController } from "./updates";
import { createUpdateNetwork } from "./updateNetwork";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type ManagedProcess = {
  name: string;
  child: ChildProcess;
};

type RuntimeInfo = {
  serverPort: number;
  gatewayPort: number;
  gateway: GatewayRuntimeState;
  runtimeRoot: string;
  logPath: string;
};

type GatewayRuntimeState =
  | { state: "stopped" | "starting" | "ready" }
  | { state: "error"; error: string };

type ModelConfigurationState = {
  state: "needs_configuration" | "ready" | "empty" | "invalid";
  revision?: string;
};

type BundledGitPaths = {
  root: string;
  bash: string;
  git: string;
  pathEntries: string[];
};

type RuntimeStatus = {
  phase: "starting" | "config" | "server" | "awaiting_configuration" | "gateway" | "ready" | "error" | "stopped";
  message: string;
  logPath?: string;
  error?: string;
  progress?: number;
  startedAt?: number;
  phaseStartedAt?: number;
};

let mainWindow: BrowserWindow | null = null;
let desktopMenuState = { ...emptyMenuState };
let runtime: RuntimeManager | null = null;
let isQuitting = false;
let runtimeStartPromise: Promise<RuntimeInfo> | null = null;
let lastRuntimeStatus: RuntimeStatus | null = null;
let startupPageUrl = '';
let rendererLog: RuntimeLogWriter | undefined;
let updateOrigin: string | null = null;
let desktopTray: ReturnType<typeof createDesktopTray> | null = null;
let companion: ReturnType<typeof createDesktopCompanion> | undefined;

const APP_ID = "cn.pilotdeck.desktop";
const APP_ICONS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "icon-mac.png",
  win32: "icon.ico",
  linux: "linux/512x512.png",
};
const EXTERNAL_NAVIGATION_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const PLAYWRIGHT_BROWSER_DIR = "playwright-browsers";
const DEFAULT_UPDATE_REPOSITORY = "OpenBMB/PilotDeck";
const PROCESS_LAUNCH_CWD = process.cwd();
// Electron requires this before ready; saving the preference takes effect on
// the next launch, never by changing a live window's renderer settings.
const startupHardwareAcceleration = readAppearance().interfacePreferences?.hardwareAcceleration !== false;
if (!startupHardwareAcceleration) app.disableHardwareAcceleration();

type BuildMetadata = {
  version?: string;
  buildTime?: string;
  releaseDate?: string;
  commitSha?: string;
  repository?: string;
};

class RuntimeManager {
  private readonly processes: ManagedProcess[] = [];
  private readonly expectedExits = new WeakSet<ChildProcess>();
  private readonly processDiagnostics = new WeakMap<ChildProcess, RuntimeProcessDiagnostics>();
  private readonly logPath: string;
  private logStream: RuntimeLogWriter | null = null;
  private info: RuntimeInfo | null = null;
  private serverProcess: ChildProcess | null = null;
  private gatewayProcess: ChildProcess | null = null;
  private gatewayStartPromise: Promise<void> | null = null;
  private gatewayStartAbort: AbortController | null = null;
  private gatewayStopPromise: Promise<void> | null = null;
  private commonEnv: NodeJS.ProcessEnv | null = null;
  private pilotHome: string | null = null;
  private gatewayPort: number | null = null;
  private configurationState: ModelConfigurationState | null = null;
  private gatewayState: GatewayRuntimeState = { state: "stopped" };
  private stopping = false;
  private readonly startupAbort = new AbortController();
  private startPromise: Promise<RuntimeInfo> | null = null;
  private stopPromise: Promise<void> | null = null;
  computerUse: ComputerUseController | null = null;

  constructor(
    private readonly runtimeRoot: string,
    private readonly nodeBinary: string,
  ) {
    app.setAppLogsPath(path.join(app.getPath("userData"), "logs"));
    this.logPath = path.join(app.getPath("logs"), "runtime.log");
  }

  getInfo(): RuntimeInfo | null {
    return this.info;
  }

  getLogPath(): string {
    return this.logPath;
  }

  async hasRunningTasks(): Promise<boolean> {
    if (!this.gatewayProcess || this.gatewayProcess.exitCode !== null) return false;
    if (this.gatewayState.state !== 'ready' || !this.pilotHome || !this.gatewayPort) return true;
    try {
      const token = fs.readFileSync(path.join(this.pilotHome, 'server-token'), 'utf8').trim();
      const response = await fetch(`http://127.0.0.1:${this.gatewayPort}/api/web/runtime/activity`, {
        headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(2_000),
      });
      if (!response.ok) return true;
      const activity = await response.json() as { activeTaskCount?: unknown };
      // Unknown state must retain the confirmation instead of risking a task.
      return activity.activeTaskCount !== 0;
    } catch { return true; }
  }

  start(): Promise<RuntimeInfo> {
    if (!this.startPromise) this.startPromise = this.startOwnedRuntime();
    return this.startPromise;
  }

  private async startOwnedRuntime(): Promise<RuntimeInfo> {
    this.startupAbort.signal.throwIfAborted();
    this.stopping = false;
    // Read only the new preference from the existing YAML. Broken configuration
    // uses the default here; the normal model validation still owns its errors.
    let days = 7;
    try {
      const home = process.env.PILOT_HOME || path.join(os.homedir(), '.pilotdeck');
      const file = process.env.PILOTDECK_CONFIG_PATH || path.join(home, 'pilotdeck.yaml');
      if (fs.statSync(file).size <= 1024 * 1024) {
        const yaml = require(require.resolve('yaml', { paths: [path.join(this.runtimeRoot, 'ui')] }));
        const config = yaml.parse(fs.readFileSync(file, 'utf8'));
        registerDiagnosticSecrets(config);
        days = normalizeLogRetentionDays(config?.webui?.runtime?.logRetentionDays);
      }
    } catch { /* Default retention also works when the Web server cannot boot. */ }
    setRuntimeLogRetention(days);
    this.logStream = createRuntimeLogWriter(this.logPath, { retentionDays: days });
    rendererLog ??= createRuntimeLogWriter(path.join(path.dirname(this.logPath), 'renderer.log'), { retentionDays: days });
    publishRuntimeStatus({
      phase: "starting",
      message: "Preparing PilotDeck runtime...",
      logPath: this.logPath,
    });
    this.log(`PilotDeck Desktop runtime starting from ${this.runtimeRoot}`);
    publishRuntimeStatus({
      phase: "config",
      message: "Checking local configuration...",
      logPath: this.logPath,
    });
    const config = ensurePilotHome((message) => this.log(message));
    const computerUseDirectory = path.join(app.getPath('userData'), 'computer-use');
    // macOS uses the same LaunchServices helper as standalone Web deployments.
    // Electron's own grants must not gate or request this helper's permissions.
    if (process.platform !== 'darwin') {
      this.computerUse = new ComputerUseController({
        directory: computerUseDirectory,
        resources: app.isPackaged ? path.join(process.resourcesPath, 'runtime', 'resources', 'cua-driver') : path.join(__dirname, '..', '..', '..', 'resources', 'cua-driver'),
        bundleId: APP_ID,
        permissions: () => undefined,
        requestPermission: async () => {},
        log: message => this.log(message),
      });
      await this.computerUse.initialize();
      this.startupAbort.signal.throwIfAborted();
    }

    const serverPort = await findFreePort(3001);
    this.startupAbort.signal.throwIfAborted();
    const gatewayPort = await findFreePort(18789, [serverPort]);
    this.startupAbort.signal.throwIfAborted();
    const bundledGit = resolveBundledGitPaths();
    if (bundledGit) {
      this.log(`Bundled Git Bash ready: ${bundledGit.bash}`);
    }
    const playwrightBrowsersPath = resolvePlaywrightBrowsersPath(this.runtimeRoot);
    const buildMetadata = readBuildMetadata();
    this.log(`Runtime context: ${JSON.stringify({ version: app.getVersion(), commit: buildMetadata.commitSha, platform: process.platform, arch: process.arch, nodeBinary: this.nodeBinary, inheritedNodeOptions: Boolean(process.env.NODE_OPTIONS) })}`);
    this.log(`Playwright browsers path: ${playwrightBrowsersPath}`);
    const inheritedEnv = { ...process.env };
    const configuredConfigPath = inheritedEnv.PILOTDECK_CONFIG_PATH?.trim();
    if (configuredConfigPath) {
      inheritedEnv.PILOTDECK_CONFIG_PATH = path.resolve(PROCESS_LAUNCH_CWD, configuredConfigPath);
    } else {
      delete inheritedEnv.PILOTDECK_CONFIG_PATH;
    }
    const commonEnv = withRuntimeCommandPath({
      ...inheritedEnv,
      HOME: process.env.HOME || os.homedir(),
      HOST: "127.0.0.1",
      PILOTDECK_RUNTIME_ROOT: this.runtimeRoot,
      PILOTDECK_PYTHON_ROOT: app.isPackaged
        ? path.join(process.resourcesPath, 'python-runtime')
        : path.join(__dirname, '..', 'resources', 'python-runtime'),
      PILOTDECK_DESKTOP_RUNTIME_ROOT: this.runtimeRoot,
      PILOTDECK_DESKTOP_INSTALL_ROOT: app.isPackaged ? desktopInstallationRoot(process.resourcesPath) : this.runtimeRoot,
      PILOT_HOME: config.pilotHome,
      PILOTDECK_CONFIG_DIR: config.pilotHome,
      SERVER_PORT: String(serverPort),
      PILOTDECK_GATEWAY_PORT: String(gatewayPort),
      PILOTDECK_GATEWAY_URL: `ws://127.0.0.1:${gatewayPort}/ws`,
      PILOTDECK_DESKTOP: "1",
      ...(process.platform === 'win32' ? { PILOTDECK_DOCUMENTS_DIRECTORY: app.getPath('documents') } : {}),
      PILOTDECK_COMPUTER_USE_DIRECTORY: computerUseDirectory,
      PILOTDECK_COMPUTER_USE_MCP_CONFIG: path.join(computerUseDirectory, 'mcp.json'),
      PILOTDECK_DESKTOP_VERSION: app.getVersion(),
      PILOTDECK_VERSION: app.getVersion(),
      PILOTDECK_DESKTOP_BUILD_TIME: buildMetadata.buildTime,
      PILOTDECK_COMMIT_SHA: buildMetadata.commitSha,
      PILOTDECK_GIT_SHA: buildMetadata.commitSha,
      PILOTDECK_UPDATE_REPOSITORY:
        process.env.PILOTDECK_UPDATE_REPOSITORY || buildMetadata.repository || DEFAULT_UPDATE_REPOSITORY,
      PILOTDECK_DISABLE_LOCAL_AUTH: process.env.PILOTDECK_DISABLE_LOCAL_AUTH || "1",
      PILOTDECK_SKIP_BROWSER_OPEN: "1",
      PILOTDECK_SKIP_DEFAULT_PROJECT: "1",
      PILOTDECK_RUNTIME_SUPERVISED: "1",
      PILOTDECK_LOG_PATH: this.logPath,
      PILOTDECK_LOG_CAPTURED: "1",
      PLAYWRIGHT_BROWSERS_PATH: playwrightBrowsersPath,
    }, this.runtimeRoot, this.nodeBinary, bundledGit, { packaged: app.isPackaged });
    this.commonEnv = commonEnv;
    this.pilotHome = config.pilotHome;
    this.gatewayPort = gatewayPort;
    publishRuntimeStatus({
      phase: "server",
      message: "Starting Web UI server...",
      logPath: this.logPath,
    });
    const server = this.spawnRuntime(
      "server",
      this.serverCommand(),
      path.join(this.runtimeRoot, "ui"),
      commonEnv,
      { ipc: true, critical: true },
    );
    this.serverProcess = server;
    server.on("message", (message) => this.handleServerMessage(message));
    try {
      await waitForPortOrProcessExit(server, "server", serverPort, "127.0.0.1", 90_000, this.logPath,
        { signal: this.startupAbort.signal });
    } catch (error) {
      this.startupAbort.signal.throwIfAborted();
      const message = error instanceof Error ? error.message : String(error);
      const detail = this.processDiagnostics.get(server)?.failure(message) ?? message;
      this.log(detail);
      // Configuration may now have started Gateway before Web was ready.
      await this.stopGateway().catch(stopError => this.log(`Failed to stop startup Gateway: ${String(stopError)}`));
      this.startupAbort.signal.throwIfAborted();
      throw Object.assign(new Error(detail, { cause: error }), { name: 'RuntimeStartupError' });
    }
    this.startupAbort.signal.throwIfAborted();
    this.processDiagnostics.get(server)?.markReady();

    this.info = {
      serverPort,
      gatewayPort,
      gateway: this.gatewayState,
      runtimeRoot: this.runtimeRoot,
      logPath: this.logPath,
    };
    this.log(`PilotDeck Web UI ready: http://127.0.0.1:${serverPort}`);
    if (!this.configurationState || this.configurationState.state !== "ready") {
      publishRuntimeStatus({
        phase: "awaiting_configuration",
        message: "PilotDeck is ready for model setup.",
        logPath: this.logPath,
      });
    }
    return this.info;
  }

  stop(): Promise<void> {
    this.stopping = true;
    this.startupAbort.abort(new DOMException('Desktop runtime startup canceled', 'AbortError'));
    if (!this.stopPromise) {
      const pending = this.stopOwnedProcesses();
      this.stopPromise = pending;
      // Successful disposal stays memoized. A failed cleanup can be retried.
      void pending.catch(() => { if (this.stopPromise === pending) this.stopPromise = null; });
    }
    return this.stopPromise;
  }

  private async stopOwnedProcesses(): Promise<void> {
    const failures: unknown[] = [];
    try { await this.computerUse?.stop(); this.computerUse = null; }
    catch (error) { failures.push(error); this.log(`Failed to stop computer use: ${String(error)}`); }
    await this.gatewayStopPromise?.catch(() => undefined);
    for (const proc of [...this.processes].reverse()) {
      this.expectedExits.add(proc.child);
      await killProcessTree(proc.child).then(() => {
        const index = this.processes.indexOf(proc);
        if (index >= 0) this.processes.splice(index, 1);
      }).catch((error) => {
        failures.push(error);
        this.log(`Failed to stop ${proc.name}: ${String(error)}`);
      });
    }
    if (failures.length) throw new Error("Failed to stop desktop runtime; process records retained for recovery");
    this.serverProcess = null;
    this.gatewayProcess = null;
    this.gatewayStartPromise = null;
    this.log("PilotDeck Desktop runtime stopped");
    this.logStream?.close();
    this.logStream = null;
    this.info = null;
    this.commonEnv = null;
    this.pilotHome = null;
    this.gatewayPort = null;
    this.gatewayStopPromise = null;
    this.configurationState = null;
    this.gatewayState = { state: "stopped" };
    publishRuntimeStatus({
      phase: "stopped",
      message: "PilotDeck runtime stopped.",
      logPath: this.logPath,
    });
  }

  private gatewayCommand(): string[] {
    const builtEntry = path.join(this.runtimeRoot, "dist", "src", "cli", "pilotdeck.js");
    if (fs.existsSync(builtEntry)) {
      return [this.nodeBinary, ...runtimeReportArguments(), builtEntry, "server"];
    }
    if (app.isPackaged || process.env.PILOTDECK_DESKTOP_RUNTIME_ROOT) {
      throw new Error(`Compiled PilotDeck gateway entry not found: ${builtEntry}`);
    }
    return [this.nodeBinary, ...runtimeReportArguments(), "--import", "tsx", path.join(this.runtimeRoot, "src", "cli", "pilotdeck.ts"), "server"];
  }

  private serverCommand(): string[] {
    const entry = fs.existsSync(path.join(this.runtimeRoot, 'ui/server/supervisedBootstrap.js'))
      ? 'server/supervisedBootstrap.js' : 'server/index.js';
    if (app.isPackaged || process.env.PILOTDECK_DESKTOP_RUNTIME_ROOT) {
      return [this.nodeBinary, entry];
    }
    return [this.nodeBinary, "--import", "tsx", entry];
  }

  private spawnRuntime(
    name: string,
    command: string[],
    cwd: string,
    env: NodeJS.ProcessEnv,
    options: { ipc?: boolean; critical?: boolean } = {},
  ): ChildProcess {
    const [bin, ...args] = command;
    if (!bin) throw new Error(`Missing command for ${name}`);
    const { spawnManaged } = require(path.join(this.runtimeRoot, "ui/server/utils/processTree.js"));
    const child: ChildProcess = spawnManaged(bin, args, {
      cwd,
      env,
      stdio: options.ipc
        ? ["ignore", "pipe", "pipe", "ipc"]
        : ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
      windowsHide: process.platform === "win32",
    }, this.nodeBinary);
    this.processes.push({ name, child });
    const diagnostics = new RuntimeProcessDiagnostics(name, this.logPath, line => this.log(`[${name}] ${line}`));
    this.processDiagnostics.set(child, diagnostics);
    this.log(`[${name}] spawn ${bin} ${args.join(" ")}`);
    this.log(`[${name}] diagnostic=${diagnostics.id}`);

    diagnostics.attach(child.stdout, child.stderr);
    child.on("managed-exit", (code, signal, startupError) => {
      // Retain the group record until stop() confirms all descendants exited.
      this.log(`[${name}] exited code=${code ?? "null"} signal=${signal ?? "null"}`);
      if (this.expectedExits.delete(child)) return;
      if (name === "gateway" && this.gatewayProcess === child) {
        this.gatewayProcess = null;
        if (!isQuitting) {
          const detail = diagnostics.exited(code, signal, startupError);
          this.log(detail);
          this.setGatewayState({ state: "error", error: detail });
          publishRuntimeStatus({
            phase: "error",
            message: "Gateway exited unexpectedly. The Web UI is still available.",
            logPath: this.logPath,
            error: detail,
          });
        }
        return;
      }
      if (!isQuitting && this.info && options.critical) {
        publishRuntimeStatus({
          phase: "error",
          message: `${name} exited unexpectedly. See runtime log for details.`,
          logPath: this.logPath,
          error: diagnostics.exited(code, signal, startupError),
        });
      }
    });
    return child;
  }

  private handleServerMessage(message: unknown): void {
    if (!message || typeof message !== "object" || !("type" in message)) return;
    if (this.stopping && message.type !== 'pilotdeck:computer-use-request') return;
    const runtimeMessage = message as {
      type?: string;
      configuration?: ModelConfigurationState;
      id?: string;
      action?: string;
      value?: unknown;
      days?: unknown;
    };
    if (runtimeMessage.type === 'pilotdeck:log-retention') {
      setRuntimeLogRetention(runtimeMessage.days);
      return;
    }
    if (runtimeMessage.type === 'pilotdeck:computer-use-request' && typeof runtimeMessage.id === 'string') {
      const reply = (status?: unknown, error?: string) => {
        if (this.serverProcess?.connected) this.serverProcess.send({ type: 'pilotdeck:computer-use-response', id: runtimeMessage.id, status, error }, () => {});
      };
      void (async () => {
        if (this.stopping || !this.computerUse) throw new Error('Computer use host is not ready');
        switch (runtimeMessage.action) {
          case 'status': return this.computerUse.status();
          case 'setEnabled': return this.computerUse.setEnabled(runtimeMessage.value);
          case 'refresh': return this.computerUse.refresh();
          case 'requestPermission': return this.computerUse.requestPermission(runtimeMessage.value);
          case 'revealPermissionApp': return this.computerUse.revealPermissionApp();
          default: throw new Error('Invalid computer use action');
        }
      })().then(status => reply(status), error => reply(undefined, String(error.message || error)));
      return;
    }
    if (runtimeMessage.type === "pilotdeck:configuration-state" && runtimeMessage.configuration) {
      this.configurationState = runtimeMessage.configuration;
      if (runtimeMessage.configuration.state === "ready") {
        void this.startGateway().catch(error => this.reportGatewayError(error));
      } else {
        void this.stopGateway().catch(error => this.reportGatewayError(error));
        publishRuntimeStatus({
          phase: "awaiting_configuration",
          message: runtimeMessage.configuration.state === "invalid"
            ? "Model configuration needs attention."
            : "PilotDeck is ready for model setup.",
          logPath: this.logPath,
        });
      }
      return;
    }
    if (runtimeMessage.type === "pilotdeck:retry-gateway" && this.configurationState?.state === "ready") {
      void this.stopGateway().then(() => this.startGateway()).catch(error => this.reportGatewayError(error));
    }
  }

  private startGateway(): Promise<void> {
    if (this.stopping || this.configurationState?.state !== "ready") return Promise.resolve();
    if (this.gatewayStopPromise) {
      return this.gatewayStopPromise.then(() => this.startGateway());
    }
    if (this.gatewayProcess && this.gatewayProcess.exitCode === null) return Promise.resolve();
    if (this.gatewayStartPromise) {
      // Only an explicit start following cancellation should queue a replacement.
      // A Web startup failure also stops the Gateway and must not restart it.
      return this.gatewayStartAbort?.signal.aborted
        ? this.gatewayStartPromise.then(() => this.startGateway())
        : this.gatewayStartPromise;
    }
    this.gatewayStartAbort = new AbortController();
    const signal = AbortSignal.any([this.startupAbort.signal, this.gatewayStartAbort.signal]);
    this.gatewayStartPromise = this.launchGateway(signal).finally(() => {
      this.gatewayStartPromise = null;
      this.gatewayStartAbort = null;
    });
    return this.gatewayStartPromise;
  }

  private async launchGateway(signal: AbortSignal): Promise<void> {
    if (!this.commonEnv || !this.pilotHome || !this.gatewayPort) return;
    this.setGatewayState({ state: "starting" });
    publishRuntimeStatus({
      phase: "gateway",
      message: "Starting local gateway...",
      logPath: this.logPath,
    });

    let gateway: ChildProcess | null = null;
    try {
      // An exited gateway may still own descendants. Clear that group before
      // starting a replacement, just as we do before installing an update.
      for (const proc of [...this.processes].filter(proc => proc.name === "gateway")) {
        this.expectedExits.add(proc.child);
        await this.stopManagedProcess(proc.child);
      }
      if (signal.aborted || this.configurationState?.state !== "ready") return;
      gateway = this.spawnRuntime(
        "gateway",
        this.gatewayCommand(),
        this.pilotHome,
        this.commonEnv,
      );
      this.gatewayProcess = gateway;
      await waitForPortOrProcessExit(
        gateway,
        "gateway",
        this.gatewayPort,
        "127.0.0.1",
        90_000,
        this.logPath,
        { signal },
      );
      if (signal.aborted || this.gatewayProcess !== gateway) return;
      this.processDiagnostics.get(gateway)?.markReady();
      this.setGatewayState({ state: "ready" });
      publishRuntimeStatus({
        phase: "ready",
        message: "PilotDeck is ready.",
        logPath: this.logPath,
      });
    } catch (error) {
      if (signal.aborted) return;
      if (gateway && this.gatewayProcess !== gateway) return;
      if (gateway && this.gatewayProcess === gateway) {
        this.expectedExits.add(gateway);
        try {
          await this.stopManagedProcess(gateway);
          this.gatewayProcess = null;
        } catch (stopError) { error = stopError; }
      }
      if (signal.aborted) return;
      const message = error instanceof Error ? error.message : String(error);
      const detail = gateway ? this.processDiagnostics.get(gateway)?.failure(message) ?? message : message;
      this.log(`Gateway failed to start: ${detail}`);
      this.setGatewayState({ state: "error", error: detail });
      publishRuntimeStatus({
        phase: "error",
        message: "Gateway failed to start. The Web UI is still available.",
        logPath: this.logPath,
        error: detail,
      });
    }
  }

  private async stopGateway(): Promise<void> {
    if (this.gatewayStopPromise) return this.gatewayStopPromise;
    this.gatewayStartAbort?.abort();
    const gateway = this.gatewayProcess;
    this.gatewayStopPromise = (async () => {
      if (gateway) {
        // Readiness can reject while the intentional termination is in flight.
        // Detach it first so that rejection cannot overwrite the Web failure.
        this.gatewayProcess = null;
        this.expectedExits.add(gateway);
        try { await this.stopManagedProcess(gateway); }
        catch (error) { this.gatewayProcess = gateway; throw error; }
      }
      this.setGatewayState({ state: "stopped" });
    })().finally(() => {
      this.gatewayStopPromise = null;
    });
    return this.gatewayStopPromise;
  }

  private reportGatewayError(error: unknown): void {
    const detail = error instanceof Error ? error.message : String(error);
    this.log(`Gateway operation failed: ${detail}`);
    this.setGatewayState({ state: "error", error: detail });
  }

  private async stopManagedProcess(child: ChildProcess): Promise<void> {
    await killProcessTree(child);
    const index = this.processes.findIndex(proc => proc.child === child);
    if (index >= 0) this.processes.splice(index, 1);
  }

  private setGatewayState(state: GatewayRuntimeState): void {
    this.gatewayState = state;
    if (this.info) this.info.gateway = state;
    const server = this.serverProcess;
    if (!server || !server.connected) return;
    server.send({
      type: "pilotdeck:gateway-state",
      ...state,
    }, (error) => {
      if (error) this.log(`Failed to publish Gateway state: ${error.message}`);
    });
  }

  private log(message: string): void {
    const line = `${new Date().toISOString()} ${redactDiagnostic(message)}${os.EOL}`;
    this.logStream?.write(line);
    if (!app.isPackaged) process.stdout.write(line);
  }
}

async function ensureRuntime(): Promise<RuntimeInfo> {
  if (runtime?.getInfo()) {
    return runtime.getInfo()!;
  }
  if (runtimeStartPromise) {
    return runtimeStartPromise;
  }
  const runtimeRoot = resolveRuntimeRoot();
  const nodeBinary = resolveNodeBinary();
  const candidate = new RuntimeManager(runtimeRoot, nodeBinary);
  runtime = candidate;
  const pending = candidate.start().catch(async (error) => {
    await candidate.stop().catch(() => undefined);
    throw error;
  });
  runtimeStartPromise = pending;
  const clearPending = () => {
    if (runtimeStartPromise === pending) runtimeStartPromise = null;
  };
  void pending.then(clearPending, clearPending);
  return pending;
}

async function stopRuntime(): Promise<void> {
  const currentRuntime = runtime;
  const pendingStartup = runtimeStartPromise;
  // Stop cancels readiness first; waiting for startup first would delay Quit
  // until the full startup timeout even when the owned server is stalled.
  await currentRuntime?.stop();
  await pendingStartup?.catch(() => undefined);
  if (runtime === currentRuntime) runtime = null;
  if (runtimeStartPromise === pendingStartup) runtimeStartPromise = null;
}

function isMainWindowForeground(): boolean {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized() && mainWindow.isFocused());
}

async function createOrShowWindow(): Promise<void> {
  if (isQuitting) return;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (process.platform === "darwin") app.show();
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  const icon = resolveAppIcon();

  nativeTheme.themeSource = readAppearance().themeMode;
  desktopMenuState = { ...emptyMenuState };
  updateApplicationMenu();

  const ozone = app.commandLine.getSwitchValue('ozone-platform');
  const wayland = process.platform === 'linux' &&
    (ozone === 'wayland' || (ozone !== 'x11' && Boolean(process.env.WAYLAND_DISPLAY)));
  const windowState = prepareWindow(app.getPath('userData'), screen, wayland);
  mainWindow = new BrowserWindow({
    ...windowChromeOptions(process.platform, nativeTheme.shouldUseDarkColors, readAppearance().lightAppearance),
    show: false,
    ...windowState.options,
    title: "PilotDeck",
    ...(icon ? { icon } : {}),
    // Windows and Linux show their application menus in the title-bar overlay.
    autoHideMenuBar: process.platform === "win32" || process.platform === "linux",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const recoveryWindow = mainWindow;
  windowState.track(recoveryWindow);
  notifications.foreground(); // Clear stale OS badges when creating the main window.
  recoveryWindow.on('focus', () => notifications.foreground());
  const acknowledgeRestore = () => setImmediate(() => {
    // Window managers can deliver restoration and focus in different orders.
    // Confirm native foreground state after restore/show as well.
    if (mainWindow === recoveryWindow && isMainWindowForeground()) notifications.foreground();
  });
  recoveryWindow.on('restore', acknowledgeRestore);
  recoveryWindow.on('show', acknowledgeRestore);
  let allowInitialShow = true;
  const cancelInitialShow = () => { allowInitialShow = false; };
  recoveryWindow.once("close", cancelInitialShow);
  recoveryWindow.once("hide", cancelInitialShow);
  recoveryWindow.once("minimize", cancelInitialShow);
  recoveryWindow.once("ready-to-show", () => {
    recoveryWindow.off("close", cancelInitialShow);
    recoveryWindow.off("hide", cancelInitialShow);
    recoveryWindow.off("minimize", cancelInitialShow);
    if (!isQuitting && allowInitialShow) recoveryWindow.show();
  });
  // On Windows these events fire before isFullScreen() reflects the new state.
  recoveryWindow.on("enter-full-screen", () => setImmediate(publishWindowState));
  recoveryWindow.on("leave-full-screen", () => setImmediate(publishWindowState));
  recoveryWindow.webContents.on("did-start-navigation", (_event, _url, inPlace, isMainFrame) => {
    if (!isMainFrame || inPlace) return;
    companion?.reset();
    desktopMenuState = { ...emptyMenuState };
    updateApplicationMenu();
  });
  recoveryWindow.webContents.on("render-process-gone", () => {
    companion?.reset();
    desktopMenuState = { ...emptyMenuState };
    updateApplicationMenu();
  });
  recoveryWindow.webContents.on("before-input-event", (_event, input) => {
    // Native menu accelerators must not bypass focused editors' Find/Bold keys.
    recoveryWindow.webContents.setIgnoreMenuShortcuts(
      isRendererEditingShortcut(process.platform, input),
    );
  });
  lifecycle.attachWindow(recoveryWindow);
  // Windows logoff/shutdown does not go through app's normal quit events.
  // Respect the OS session end without displaying a quit confirmation.
  recoveryWindow.on("session-end", () => {
    isQuitting = true;
    desktopTray?.dispose();
  });
  installRendererRecovery(recoveryWindow, {
    isQuitting: () => isQuitting,
    isChinese: () => readAppearance().language === "zh-CN",
    showDialog: (options) => dialog.showMessageBox(recoveryWindow, options),
    log: (event, details) => {
      const line = `${new Date().toISOString()} [renderer] ${event} ${JSON.stringify(details)}\n`;
      rendererLog ??= createRuntimeLogWriter(path.join(app.getPath("logs"), "renderer.log"));
      rendererLog.write(redactDiagnostic(line));
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalNavigation(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!shouldOpenInSystemBrowser(url)) return;
    event.preventDefault();
    openExternalNavigation(url);
  });

  mainWindow.on("closed", () => {
    companion?.reset();
    mainWindow = null;
    desktopMenuState = { ...emptyMenuState };
    updateApplicationMenu();
  });

  // Hashed assets and revalidated HTML already handle software updates.
  // Clearing the entire HTTP cache here made every window start a cold load.
  startupPageUrl = `data:text/html;charset=utf-8,${encodeURIComponent(renderLoadingHtml(readAppearance()))}`;
  await mainWindow.loadURL(startupPageUrl);
  if (lastRuntimeStatus) {
    sendRuntimeStatus(lastRuntimeStatus);
  }
}

async function loadRuntimeUrl(info: RuntimeInfo): Promise<void> {
  if (isQuitting) return;
  updateOrigin = `http://127.0.0.1:${info.serverPort}`;
  if (!mainWindow || mainWindow.isDestroyed()) {
    await createOrShowWindow();
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  await mainWindow.loadURL(`http://127.0.0.1:${info.serverPort}`);
}

function publishRuntimeStatus(status: RuntimeStatus): void {
  const restarting = status.phase === 'starting' || status.phase === 'gateway' && ['error', 'ready', 'stopped'].includes(lastRuntimeStatus?.phase ?? '');
  const previous = restarting ? 0 : lastRuntimeStatus?.progress ?? 0;
  status.progress = Math.max(previous, startupProgress[status.phase] ?? previous);
  status.startedAt = restarting ? Date.now() : lastRuntimeStatus?.startedAt ?? Date.now();
  status.phaseStartedAt = restarting || status.phase !== lastRuntimeStatus?.phase ? Date.now() : lastRuntimeStatus?.phaseStartedAt ?? Date.now();
  lastRuntimeStatus = status;
  sendRuntimeStatus(status);
}

function sendRuntimeStatus(status: RuntimeStatus): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("pilotdeck:runtime-status", status);
}

function shouldOpenInSystemBrowser(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (!EXTERNAL_NAVIGATION_PROTOCOLS.has(parsed.protocol)) {
    return false;
  }

  const info = runtime?.getInfo();
  const isLoopbackHost =
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "[::1]" ||
    parsed.hostname === "::1";
  if (info && isLoopbackHost && parsed.port === String(info.serverPort)) {
    return false;
  }

  return true;
}

function openExternalNavigation(rawUrl: string): boolean {
  if (!shouldOpenInSystemBrowser(rawUrl)) {
    return false;
  }
  void shell.openExternal(rawUrl);
  return true;
}

async function startRuntimeAndLoad(): Promise<void> {
  if (isQuitting) return;
  try {
    const info = await ensureRuntime();
    await loadRuntimeUrl(info);
  } catch (error) {
    if (isQuitting || (error instanceof Error && error.name === 'AbortError')) return;
    const detail = error instanceof Error && error.name === 'RuntimeStartupError'
      ? error.message
      : new RuntimeProcessDiagnostics("desktop", runtime?.getLogPath() || path.join(app.getPath("logs"), "runtime.log")).failure(error instanceof Error ? error.stack ?? error.message : String(error));
    publishRuntimeStatus({
      phase: "error",
      message: "PilotDeck failed to start.",
      logPath: runtime?.getLogPath(),
      error: detail,
    });
  }
}

async function restoreMainWindow(): Promise<void> {
  const needsWindow = !mainWindow || mainWindow.isDestroyed();
  await createOrShowWindow();
  // Restoring a hidden/minimized window must not reload the UI or restart tasks.
  if (needsWindow && !isQuitting) await startRuntimeAndLoad();
}

async function retryRuntime(): Promise<void> {
  if (isQuitting) return;
  const currentRuntime = runtime;
  await stopRuntime();
  if (isQuitting) return;
  publishRuntimeStatus({ phase: 'starting', message: 'Preparing PilotDeck runtime...', logPath: currentRuntime?.getLogPath() });
  if (!mainWindow || mainWindow.isDestroyed()) {
    await createOrShowWindow();
  } else {
    startupPageUrl = `data:text/html;charset=utf-8,${encodeURIComponent(renderLoadingHtml(readAppearance()))}`;
    await mainWindow.loadURL(startupPageUrl);
  }
  await startRuntimeAndLoad();
}


function resolveRuntimeRoot(): string {
  if (process.env.PILOTDECK_DESKTOP_RUNTIME_ROOT) {
    return path.resolve(process.env.PILOTDECK_DESKTOP_RUNTIME_ROOT);
  }
  // `electron .` reports isPackaged=true for this checkout, so development is
  // detected through defaultApp and served from the build-runtime staging dir
  // instead of a stale copy that may exist under Electron's resources folder.
  if (process.defaultApp) {
    const staged = path.resolve(__dirname, "..", ".runtime", "app");
    if (fs.existsSync(path.join(staged, "ui", "dist", "index.html"))) return staged;
    return path.resolve(__dirname, "..", "..", "..");
  }
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "runtime");
  }
  return path.resolve(__dirname, "..", "..", "..");
}

function resolveNodeBinary(): string {
  if (process.env.PILOTDECK_DESKTOP_NODE) {
    return process.env.PILOTDECK_DESKTOP_NODE;
  }
  if (!app.isPackaged) {
    return process.platform === "win32" ? "node.exe" : "node";
  }
  const nodeRoot = path.join(process.resourcesPath, "node");
  const binary = process.platform === "win32"
    ? path.join(nodeRoot, "node.exe")
    : path.join(nodeRoot, "bin", "node");
  if (!fs.existsSync(binary)) {
    throw new Error(`Bundled Node runtime not found: ${binary}`);
  }
  return binary;
}

function resolveBundledGitPaths(): BundledGitPaths | undefined {
  if (process.platform !== "win32") {
    return undefined;
  }

  const configuredRoot = process.env.PILOTDECK_DESKTOP_GIT_ROOT
    ? path.resolve(process.env.PILOTDECK_DESKTOP_GIT_ROOT)
    : undefined;
  const root = configuredRoot
    ?? (app.isPackaged
      ? path.join(process.resourcesPath, "git")
      : path.resolve(__dirname, "..", "resources", "git"));
  const bash = path.join(root, "bin", "bash.exe");
  const git = path.join(root, "cmd", "git.exe");

  if (!fs.existsSync(bash) || !fs.existsSync(git)) {
    if (configuredRoot || app.isPackaged) {
      throw new Error(`Bundled Git Bash not found under ${root}`);
    }
    return undefined;
  }

  return {
    root,
    bash,
    git,
    pathEntries: [
      path.join(root, "cmd"),
      path.join(root, "bin"),
      path.join(root, "usr", "bin"),
      path.join(root, "mingw64", "bin"),
    ],
  };
}

function resolveAppIcon(fileName = APP_ICONS[process.platform] ?? "icon.png"): string | undefined {
  // `electron .` reports isPackaged for this checkout, so development is
  // detected through defaultApp and served from the checkout's icon set.
  const iconPath = app.isPackaged && !process.defaultApp
    ? path.join(process.resourcesPath, "icons", fileName)
    : path.resolve(__dirname, "..", "resources", "icons", fileName);
  return fs.existsSync(iconPath) ? iconPath : undefined;
}

function loadTrayImage(fileName: string) {
  const iconPath = resolveAppIcon(fileName);
  if (!iconPath) throw new Error(`PilotDeck tray icon is missing: ${fileName}`);
  const image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) throw new Error(`PilotDeck tray icon is invalid: ${fileName}`);
  return image;
}

function resolvePlaywrightBrowsersPath(runtimeRoot: string): string {
  if (hasBundledPlaywrightBrowser(runtimeRoot)) {
    return "0";
  }
  const browsersPath = path.join(app.getPath("userData"), PLAYWRIGHT_BROWSER_DIR);
  fs.mkdirSync(browsersPath, { recursive: true });
  return browsersPath;
}

function hasBundledPlaywrightBrowser(runtimeRoot: string): boolean {
  const browsersRoot = path.join(runtimeRoot, "node_modules", "playwright-core", ".local-browsers");
  let entries: string[];
  try {
    entries = fs.readdirSync(browsersRoot);
  } catch {
    return false;
  }
  return entries.some((entry) => {
    if (!/^chromium(?:-|_)/u.test(entry)) return false;
    return fs.existsSync(path.join(browsersRoot, entry, "INSTALLATION_COMPLETE"));
  });
}

function readBuildMetadata(): BuildMetadata {
  const metadataPath = app.isPackaged
    ? path.join(process.resourcesPath, "build-metadata.json")
    : path.resolve(__dirname, "..", "resources", "build-metadata.json");
  try {
    return JSON.parse(fs.readFileSync(metadataPath, "utf8")) as BuildMetadata;
  } catch {
    return {};
  }
}

function ensurePilotHome(log: (message: string) => void): { pilotHome: string } {
  const pilotHome = process.env.PILOT_HOME
    ? path.resolve(process.env.PILOT_HOME)
    : path.join(os.homedir(), ".pilotdeck");
  fs.mkdirSync(pilotHome, { recursive: true });
  log(`PilotDeck home ready at ${pilotHome}`);
  return { pilotHome };
}

async function killProcessTree(child: ChildProcess): Promise<void> {
  const { stopProcessTree } = require(path.join(resolveRuntimeRoot(), "ui/server/utils/processTree.js"));
  await stopProcessTree(child);
}

let updateController: ReturnType<typeof createUpdateController> | null = null;
function getUpdateController() {
  if (updateController) return updateController;
  // Node bundled with Electron supports require(ESM). Reuse the same release
  // discovery module as Web, from the packaged runtime outside app.asar.
  const releases = require(path.join(resolveRuntimeRoot(), "ui/server/services/releaseService.js"));
  const repository = releases.normalizeRepository(process.env.PILOTDECK_UPDATE_REPOSITORY || readBuildMetadata().repository || DEFAULT_UPDATE_REPOSITORY);
  const linuxPackageType = process.platform === "linux" && app.isPackaged
    ? fs.readFileSync(path.join(process.resourcesPath, "package-type"), "utf8").trim() : "deb";
  const updater = process.platform === "darwin" ? new MacUpdater()
    : process.platform === "win32" ? new NsisUpdater()
      : linuxPackageType === "rpm" ? new RpmUpdater() : new DebUpdater();
  // The updater launches NSIS without a directory-page choice. Pass the
  // executable's actual installed directory so custom paths survive upgrades.
  if (updater instanceof NsisUpdater && app.isPackaged) updater.installDirectory = path.dirname(app.getPath("exe"));
  const network = createUpdateNetwork(updater.netSession, () => {
    const configService = require(path.join(resolveRuntimeRoot(), "ui/server/services/pilotdeckConfig.js"));
    const record = configService.readPilotDeckConfigFile();
    if (record.parseError) throw new Error("Invalid PilotDeck proxy configuration");
    return record.config.proxy;
  });
  updater.on("login", network.login);
  const downloadControl = installUpdateDownloadControl(updater);
  const { createDesktopReleaseService } = require(path.join(resolveRuntimeRoot(), "ui/server/services/desktopReleaseService.js"));
  const routeCache = path.join(app.getPath("userData"), "update-route.json");
  const releaseService = createDesktopReleaseService({ repository, currentVersion: app.getVersion(), fetchImpl: network.fetch, probe: network.probe, checkDownload: network.checkDownload,
    routeStore: {
      read: () => JSON.parse(fs.readFileSync(routeCache, "utf8")),
      write: (record: unknown) => {
        fs.writeFileSync(`${routeCache}.tmp`, JSON.stringify(record), "utf8");
        fs.renameSync(`${routeCache}.tmp`, routeCache);
      },
    },
  });
  updateController = createUpdateController({
    updater, downloadControl, repository, platform: process.platform, arch: process.arch,
    version: app.getVersion(), packaged: app.isPackaged, linuxPackageType,
    prepareNetwork: network.prepare,
    latestRelease: releaseService.latestRelease,
    downloadBases: releaseService.downloadBases,
    downloadAvailable: releaseService.downloadAvailable,
    downloadSucceeded: releaseService.downloadSucceeded,
    downloadFailed: releaseService.downloadFailed,
    compareVersions: releases.compareVersions,
    prepareToInstall: async () => {
      isQuitting = true;
      companion?.pause(true);
      await stopRuntime();
    },
    recoverRuntime: async () => {
      isQuitting = false;
      companion?.pause(false);
      await retryRuntime();
    },
  });
  return updateController;
}

function requireUpdateSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) {
  const frame = event.senderFrame;
  // Only our loaded application can start or cancel an update; never a child
  // frame or external page. Status remains available while runtime is stopping.
  if (!mainWindow || event.sender !== mainWindow.webContents || frame !== event.sender.mainFrame) throw new Error("Invalid update sender");
  const url = new URL(frame.url);
  if (!updateOrigin || url.origin !== updateOrigin) throw new Error("Invalid update origin");
}
const notifications = createDesktopNotifications({
  platform: process.platform,
  isForeground: isMainWindowForeground,
  supported: () => Notification.isSupported(),
  read: () => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'notifications.json'), 'utf8')); } catch { return null; } },
  save: value => fs.writeFileSync(path.join(app.getPath('userData'), 'notifications.json'), JSON.stringify(value)),
  reminderReceipts: {
    read: () => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'scheduled-notifications.json'), 'utf8')); } catch { return []; } },
    write: value => {
      const file = path.join(app.getPath('userData'), 'scheduled-notifications.json');
      fs.writeFileSync(file + '.tmp', JSON.stringify(value), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
    },
  },
  dismissReminder: data => mainWindow?.webContents.send('pilotdeck:notification-dismissed', data),
  restore: () => process.platform === 'darwin' ? Notification.getHistory() : Promise.resolve([]),
  globalReminderActivation: process.platform === 'win32',
  removeReminder: process.platform === 'darwin' ? id => Notification.remove(id) : undefined,
  create: payload => new Notification(nativeNotificationOptions(process.platform, payload)),
  setBadge: count => app.setBadgeCount(count),
  setTrayBadge: count => desktopTray?.setNotificationCount(count),
  setOverlay: (bitmap, label) => mainWindow?.setOverlayIcon(bitmap ? nativeImage.createFromBitmap(bitmap, { width: 32, height: 32 }) : null, label),
  navigate: async data => {
    await restoreMainWindow();
    mainWindow?.webContents.send('pilotdeck:notification-navigate', data);
  },
  report: error => console.warn('Desktop notification:', error),
});
ipcMain.handle('pilotdeck:notification-status', event => { requireUpdateSender(event); return notifications.status(); });
ipcMain.handle('pilotdeck:notification-preferences', (event, value) => { requireUpdateSender(event); return notifications.preferences(value); });
ipcMain.handle('pilotdeck:notification-reconcile', (event, value) => { requireUpdateSender(event); return notifications.reconcileReminders(value); });
ipcMain.handle('pilotdeck:notification-dismiss', (event, data) => { requireUpdateSender(event); return notifications.dismissReminder(data); });
ipcMain.handle('pilotdeck:notification-show', (event, value) => { requireUpdateSender(event); return notifications.show(value); });
ipcMain.handle('pilotdeck:notification-reminder', (event, value) => { requireUpdateSender(event); return notifications.record(value); });
ipcMain.handle('pilotdeck:notification-scope', (event, value) => { requireUpdateSender(event); notifications.setScope(value); void notifications.restoreReminders().catch(error => console.warn('Notification restore failed:', error)); });
ipcMain.handle('pilotdeck:notification-settings', async event => {
  requireUpdateSender(event);
  if (process.platform === 'darwin') {
    try { await shell.openExternal(`x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=${APP_ID}`); }
    catch { await shell.openExternal('x-apple.systempreferences:com.apple.preference.notifications'); }
    return true;
  }
  if (process.platform === 'win32') { await shell.openExternal('ms-settings:notifications'); return true; }
  if (process.platform === 'linux') {
    const kde = /kde/i.test(process.env.XDG_CURRENT_DESKTOP || '');
    return new Promise<boolean>(resolve => {
      const child = spawn(kde ? 'systemsettings' : 'gnome-control-center', [kde ? 'kcm_notifications' : 'notifications'], { stdio: 'ignore', detached: true });
      child.on('error', () => resolve(false));
      child.on('spawn', () => { child.unref(); resolve(true); });
    });
  }
  return false;
});
for (const [channel, action] of Object.entries({
  "pilotdeck:about-info": () => desktopAboutInfo(desktopAboutContext()),
  "pilotdeck:update-check": () => getUpdateController().check(),
  "pilotdeck:update-status": () => getUpdateController().status(),
  "pilotdeck:update-start": () => getUpdateController().start(),
  "pilotdeck:update-cancel": () => getUpdateController().cancel(),
  "pilotdeck:update-pause": () => getUpdateController().pause(),
  "pilotdeck:update-resume": () => getUpdateController().resume(),
})) {
  ipcMain.handle(channel, (event) => { requireUpdateSender(event); return action(); });
}

function readAppearance(): DesktopAppearance {
  const locale = app.isReady() ? app.getLocale() : 'en';
  try {
    return normalizeAppearance(JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "appearance.json"), "utf8")), locale);
  } catch { return normalizeAppearance(null, locale); }
}

ipcMain.handle('pilotdeck:get-layout', event => {
  requireUpdateSender(event);
  return normalizeLayout(readDeviceFile(app.getPath('userData'), 'layout.json'));
});
ipcMain.handle('pilotdeck:set-layout', (event, patch: unknown) => {
  requireUpdateSender(event);
  const directory = app.getPath('userData');
  const current = normalizeLayout(readDeviceFile(directory, 'layout.json'));
  const changes = normalizeLayout(patch);
  if (Object.keys(changes).length) writeDeviceFile(directory, 'layout.json', { ...current, ...changes });
});

ipcMain.on("pilotdeck:get-appearance", (event) => {
  try {
    requireUpdateSender(event);
    event.returnValue = readAppearance();
  } catch {
    event.returnValue = null;
  }
});

function dispatchDesktopCommand(command: DesktopCommand): void {
  if (isQuitting || !commandEnabled(command, desktopMenuState) || !mainWindow || mainWindow.isDestroyed()) return;
  if (!mainWindow.isVisible()) {
    if (process.platform === "darwin") app.show();
    mainWindow.show();
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  mainWindow.webContents.send("pilotdeck:command", command);
}

// The caption's sidebar glyph reuses the keyboard/menu command pipeline.
ipcMain.on("pilotdeck:toggle-sidebar", () => dispatchDesktopCommand("toggle-sidebar"));

function desktopAboutContext() {
  return { language: readAppearance().language, appVersion: app.getVersion(), metadata: readBuildMetadata(),
    platform: process.platform, arch: process.arch, osRelease: os.release(), versions: process.versions };
}

async function showDesktopAbout(owner: BrowserWindow): Promise<void> {
  await presentDesktopAbout(desktopAboutContext(), {
    showDialog: options => dialog.showMessageBox(owner, { ...options, icon: resolveAppIcon() }),
    copy: text => clipboard.writeText(text), openWebsite: url => shell.openExternal(url),
  });
}

function desktopMenuTemplate() {
  return buildApplicationMenu(process.platform, readAppearance().language,
    () => { void lifecycle.requestQuit(); }, {
      state: desktopMenuState, dispatch: dispatchDesktopCommand,
      help: action => {
        if (action === "version") {
          clipboard.writeText(desktopAboutInformation(desktopAboutContext()).versionInformation);
        } else if (action === "about") {
          if (mainWindow && !mainWindow.isDestroyed()) void showDesktopAbout(mainWindow).catch(error => console.error("Desktop about dialog failed", error));
        } else {
          const operation = action === "docs"
            ? shell.openExternal("https://pilotdeck.openbmb.cn/pilotdeck.github.io/docs/introduction")
            : action === "issues" ? shell.openExternal("https://github.com/OpenBMB/PilotDeck/issues")
              : shell.openPath(runtime?.getLogPath() || app.getPath("logs"));
          void operation.catch(error => console.error("Desktop help action failed", error));
        }
      },
    });
}

function updateApplicationMenu(): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate(desktopMenuTemplate()));
  if ((process.platform === "win32" || process.platform === "linux") && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setMenuBarVisibility(false);
    if (process.platform === "linux") mainWindow.webContents.send("pilotdeck:application-menu-updated");
  }
}

function publishWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const dark = nativeTheme.shouldUseDarkColors;
  const fullscreen = mainWindow.isFullScreen();
  const palette = windowPalette(dark, process.platform, readAppearance().lightAppearance);
  mainWindow.setBackgroundColor(palette.background);
  // Updating the native overlay while fullscreen can restore the window frame.
  if ((process.platform === "win32" || process.platform === "linux") && !fullscreen) mainWindow.setTitleBarOverlay({
    color: nativeOverlayColor(process.platform), symbolColor: palette.symbol, height: WINDOWS_CAPTION_HEIGHT,
  });
  mainWindow.webContents.send("pilotdeck:window-state", { dark, fullscreen, palette });
}

// Caption controls are also available in our startup data document, before the
// runtime origin exists. Application actions still require the runtime origin.
function requireCaptionSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): void {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== event.sender.mainFrame) {
    throw new Error("Invalid caption sender");
  }
  const url = new URL(event.senderFrame.url);
  if (url.protocol !== "data:" && (!updateOrigin || url.origin !== updateOrigin)) throw new Error("Invalid caption origin");
}

ipcMain.on("pilotdeck:get-window-state", event => {
  try {
    requireCaptionSender(event);
    const dark = nativeTheme.shouldUseDarkColors;
    event.returnValue = { dark, fullscreen: mainWindow!.isFullScreen(), palette: windowPalette(dark, process.platform, readAppearance().lightAppearance) };
  } catch { event.returnValue = { dark: false, fullscreen: false }; }
});
ipcMain.handle("pilotdeck:menu-state", (event, state: unknown) => {
  requireUpdateSender(event);
  const next = normalizeMenuState(state);
  if (JSON.stringify(next) === JSON.stringify(desktopMenuState)) return;
  desktopMenuState = next;
  updateApplicationMenu();
});
const captionMenus = new WeakMap<BrowserWindow, WindowsCaptionMenu>();
ipcMain.handle("pilotdeck:show-menu", (event, request?: CaptionMenuRequest) => {
  requireCaptionSender(event);
  if (process.platform !== "win32" && process.platform !== "linux") return;
  const owner = mainWindow!;
  let menus = captionMenus.get(owner);
  if (!menus) {
    menus = new WindowsCaptionMenu(owner, desktopMenuTemplate, items => Menu.buildFromTemplate(items), () => screen.getCursorScreenPoint());
    captionMenus.set(owner, menus);
  }
  return menus.show(request);
});
nativeTheme.on("updated", () => { publishWindowState(); });

ipcMain.handle("pilotdeck:set-appearance", (event, value: unknown) => {
  requireUpdateSender(event);
  const current = readAppearance();
  const appearance = saveAppearancePatch(app.getPath('userData'), current, value, app.getLocale());

  if (current.themeMode !== appearance.themeMode) nativeTheme.themeSource = appearance.themeMode;
  const paletteChanged = JSON.stringify(windowPalette(nativeTheme.shouldUseDarkColors, process.platform, current.lightAppearance)) !== JSON.stringify(windowPalette(nativeTheme.shouldUseDarkColors, process.platform, appearance.lightAppearance));
  if (paletteChanged || current.themeMode !== appearance.themeMode) publishWindowState();
  companion?.publish();
  if (current.language !== appearance.language) {
    updateApplicationMenu();
    desktopTray?.refreshMenu();
  }
});
ipcMain.handle('pilotdeck:appearance-capabilities', event => {
  requireUpdateSender(event);
  return { hardwareAcceleration: startupHardwareAcceleration };
});
ipcMain.handle('pilotdeck:save-appearance-image', (event, bytes: unknown) => {
  requireUpdateSender(event);
  return writeAppearanceImage(app.getPath('userData'), bytes, buffer => nativeImage.createFromBuffer(buffer).getSize());
});
ipcMain.handle('pilotdeck:read-appearance-image', async (event, id: unknown) => {
  requireUpdateSender(event);
  const file = appearanceImagePath(app.getPath('userData'), id);
  if ((await fs.promises.stat(file)).size > 10 * 1024 * 1024) throw new Error('Invalid background image');
  return new Uint8Array(await fs.promises.readFile(file));
});
ipcMain.handle('pilotdeck:delete-appearance-image', (event, id: unknown) => {
  requireUpdateSender(event);
  // Never remove an image referenced by the last successfully saved configuration.
  if (readAppearance().lightAppearance?.background.imageId === id) return;
  fs.rmSync(appearanceImagePath(app.getPath('userData'), id), { force: true });
});

ipcMain.handle("pilotdeck:get-runtime-info", () => runtime?.getInfo());
const uninstallDataHelper = require(app.isPackaged ? path.join(process.resourcesPath, 'uninstall-data.cjs') : path.join(__dirname, '../resources/uninstall-data.cjs'));
const uninstallOnly = process.platform === 'linux' && process.argv.includes('--uninstall');
const desktopUninstaller = createDesktopUninstaller({
  platform: process.platform, packaged: app.isPackaged, chinese: () => readAppearance().language === 'zh-CN', exists: fs.existsSync,
  run: (file, args) => new Promise(resolve => execFile(file, args, { windowsHide: true }, (error, stdout) => resolve({ code: error ? 1 : 0, stdout }))),
  confirm: options => mainWindow ? dialog.showMessageBox(mainWindow, options) : dialog.showMessageBox(options),
  stop: async () => { isQuitting = true; await stopRuntime(); },
  restore: async () => {
    isQuitting = false;
    // A partial stop can leave stale runtime info. Finish cleanup before
    // restarting, except in the standalone uninstaller which exits immediately.
    if (!uninstallOnly) await retryRuntime();
  },
  cleanup: () => {
    return uninstallDataHelper.cleanupPersonalData({ profile: os.homedir(), appData: app.getPath('appData'), localAppData: process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), pilotHome: process.env.PILOT_HOME });
  },
  notify: async message => { await dialog.showMessageBox({ type: 'info', title: 'PilotDeck', message }); },
  quit: () => { isQuitting = true; app.exit(0); },
});
ipcMain.handle('pilotdeck:uninstall-status', event => { requireUpdateSender(event); return { supported: desktopUninstaller.supported() }; });
ipcMain.handle('pilotdeck:uninstall', event => { requireUpdateSender(event); return desktopUninstaller.start(); });
ipcMain.on('pilotdeck:get-runtime-status', (event) => { event.returnValue = lastRuntimeStatus; });
ipcMain.handle('pilotdeck:save-runtime-logs', async event => {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== event.sender.mainFrame) throw new Error('Invalid log export sender');
  if (event.senderFrame.url !== startupPageUrl) requireUpdateSender(event);
  const logPath = runtime?.getLogPath() ?? lastRuntimeStatus?.logPath;
  if (!logPath) throw new Error('No runtime logs available');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: readAppearance().language === 'zh-CN' ? '下载运行日志' : 'Download runtime logs',
    defaultPath: path.join(app.getPath('downloads'), `PilotDeck-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.log`),
    filters: [{ name: readAppearance().language === 'zh-CN' ? '运行日志' : 'Runtime logs', extensions: ['log'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await exportRuntimeLogs(logPath, result.filePath);
  return { canceled: false };
});
ipcMain.handle("pilotdeck:retry-runtime", () => retryRuntime());
ipcMain.handle("pilotdeck:open-runtime-log", async () => {
  const logPath = runtime?.getLogPath() ?? lastRuntimeStatus?.logPath;
  if (logPath) {
    await shell.openPath(logPath);
  }
});
ipcMain.handle('pilotdeck:open-directory', (event, directory: unknown) => {
  requireUpdateSender(event);
  return openDesktopDirectory(directory, folder => shell.openPath(folder));
});
ipcMain.handle("pilotdeck:pick-folder", async () => {
  const owner = BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined;
  const result = owner
    ? await dialog.showOpenDialog(owner, { properties: ["openDirectory", "createDirectory"] })
    : await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
  return result.canceled ? null : result.filePaths[0] ?? null;
});

const pickFiles = createFilePicker({
  defaults: { images: app.getPath('pictures'), files: app.getPath('downloads'), directory: app.getPath('home') },
  chinese: () => readAppearance().language === 'zh-CN',
  showDialog: (owner, options) => dialog.showOpenDialog(owner, options),
});
const pickSshIdentity = createSshIdentityPicker({
  home: app.getPath('home'), chinese: () => readAppearance().language === 'zh-CN',
  showDialog: (owner, options) => dialog.showOpenDialog(owner, options),
});
ipcMain.handle('pilotdeck:pick-ssh-identity', event => {
  requireUpdateSender(event);
  return pickSshIdentity(mainWindow!);
});
ipcMain.handle('pilotdeck:pick-files', (event, request: unknown) => {
  requireUpdateSender(event);
  return pickFiles(mainWindow!, request);
});

if (process.platform === "win32") {
  app.setAppUserModelId(APP_ID);
  app.setToastActivatorCLSID(TOAST_ACTIVATOR_CLSID);
}

const lifecycle = createDesktopLifecycle({
  platform: process.platform,
  shouldConfirm: () => runtime?.hasRunningTasks() ?? false,
  canHide: () => process.platform === "darwin" || Boolean(desktopTray?.available()),
  isQuitting: () => isQuitting,
  setQuitting: value => { isQuitting = value; desktopTray?.setQuitting(value); companion?.pause(value); },
  getWindow: () => mainWindow,
  restoreWindow: restoreMainWindow,
  hideWindow: () => {
    // Hide the window explicitly: app.hide() on macOS leaves its isVisible()
    // state unchanged. Also hide the app to cover a native full-screen Space.
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
    if (process.platform === "darwin" && !companion?.enabled()) app.hide();
  },
  isChinese: () => readAppearance().language === "zh-CN",
  showDialog: (owner, options) => dialog.showMessageBox(owner, options),
  stopRuntime,
  quit: () => app.quit(),
  reportError: error => console.error("PilotDeck lifecycle operation failed", error),
  reportStopError: error => dialog.showErrorBox(startupText("PilotDeck could not stop", readAppearance().language), String(error)),
});

const ownsInstance = process.platform === "darwin" || app.requestSingleInstanceLock();
if (!ownsInstance) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    void restoreMainWindow().then(() => argv.includes('--uninstall') ? desktopUninstaller.start() : undefined).catch(error => console.error("Could not restore PilotDeck", error));
  });
  app.whenReady()
    .then(async () => {
      // Refresh only this running app. The signed ICNS remains the Finder and offline Dock icon.
      if (process.platform === "darwin") {
        try {
          const file = resolveAppIcon();
          const icon = file && nativeImage.createFromPath(file);
          if (icon && !icon.isEmpty()) app.dock?.setIcon(icon);
        } catch (error) {
          console.warn("Could not refresh the Dock icon", error);
        }
      }
      await notifications.restoreReminders().catch(error => console.warn('Notification history recovery failed:', error));
      if (process.platform === "win32") Notification.handleActivation(details => notifications.activateReminder(details.arguments));
      if (process.platform === "win32" && app.isPackaged) {
        await registerWindowsNotifications(APP_ID).catch(error => console.warn("Windows notification registration failed", error));
      }
      if (process.platform === "win32" || process.platform === "darwin" || process.platform === "linux") {
        companion = createDesktopCompanion({
          main: () => mainWindow,
          appearance: readAppearance,
          authorize: requireUpdateSender,
          refreshTray: () => desktopTray?.refreshMenu(),
          navigate: async (sessionId, scope) => {
            await restoreMainWindow();
            if (sessionId) mainWindow?.webContents.send('pilotdeck:notification-navigate', { sessionId, scope });
          },
        });
        desktopTray = createDesktopTray({
          companion,
          platform: process.platform,
          createTray: () => {
            if (process.platform === "darwin") {
              const image = loadTrayImage("trayTemplate.png");
              image.setTemplateImage(true);
              return new Tray(image);
            }
            if (process.platform === "linux") return new Tray(loadTrayImage("tray-linux.png"));
            const iconPath = resolveAppIcon();
            if (!iconPath) throw new Error("PilotDeck tray icon is missing");
            return new Tray(iconPath);
          },
          buildMenu: items => Menu.buildFromTemplate(items),
          ...(process.platform === 'linux' ? { notificationImage: (count: number) => {
            if (!count) return loadTrayImage("tray-linux.png");
            const bitmap = loadTrayImage("tray-linux-badge-base.png").toBitmap();
            const badge = nativeImage.createFromBitmap(badgeBitmap(count), { width: 32, height: 32 }).resize({ width: 20, height: 20 }).toBitmap();
            for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
              const source = (y * 20 + x) * 4;
              const target = (y * 32 + x + 12) * 4;
              const alpha = badge[source + 3] / 255;
              for (let channel = 0; channel < 3; channel++) bitmap[target + channel] = Math.round(badge[source + channel] * alpha + bitmap[target + channel] * (1 - alpha));
              bitmap[target + 3] = Math.max(bitmap[target + 3], badge[source + 3]);
            }
            return nativeImage.createFromBitmap(bitmap, { width: 32, height: 32 });
          } } : {}),
          isChinese: () => readAppearance().language === "zh-CN",
          open: lifecycle.open,
          requestQuit: lifecycle.requestQuit,
          reportError: error => console.error("PilotDeck tray operation failed", error),
        });
      }
      if (process.platform === "darwin") {
        // Shutdown is distinct from sleep: let the OS terminate without a prompt.
        powerMonitor.on("shutdown", (event?: Electron.Event) => {
          event?.preventDefault();
          void lifecycle.requestQuit(true);
        });
      }
      await createOrShowWindow();
    })
    .then(async () => {
      if (uninstallOnly) {
        try { await desktopUninstaller.start(); }
        catch (error) { dialog.showErrorBox('PilotDeck', String(error)); }
        if (!isQuitting) app.exit(0);
      } else await startRuntimeAndLoad();
    })
    .catch(async (error) => {
      const detail = error instanceof Error ? error.stack ?? error.message : String(error);
      await runtime?.stop().catch(() => undefined);
      publishRuntimeStatus({
        phase: "error",
        message: "PilotDeck failed to start.",
        logPath: runtime?.getLogPath(),
        error: detail,
      });
      void lifecycle.requestQuit(true);
    });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" && !desktopTray?.available() && !isQuitting) app.quit();
});

app.on("activate", () => {
  void lifecycle.open();
});

app.on("before-quit", event => lifecycle.beforeQuit(event));
app.on("will-quit", () => {
  companion?.dispose();
  lifecycle.dispose();
  desktopTray?.dispose();
});
