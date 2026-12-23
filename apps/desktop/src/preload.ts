import { contextBridge, ipcRenderer, webFrame, type IpcRendererEvent } from "electron";

import { installWindowChrome } from "./preloadChrome";
import type { DesktopCommand, DesktopMenuState } from "./desktopCommands";
import type { DesktopAppearance } from './appearance';
import type { FilePickerRequest, FilePickerResult } from './filePicker';
import type { NotificationPreferences, SystemNotification } from '../../../ui/shared/notifications';
import type { CompanionActivity, CompanionRead } from '../../../ui/shared/companion';

installWindowChrome(process.platform, ipcRenderer);

// A menu zoom resizes the CSS viewport without changing native window bounds.
let lastZoom = webFrame.getZoomFactor();
window.addEventListener('resize', () => {
  const zoom = webFrame.getZoomFactor();
  if (zoom === lastZoom) return;
  lastZoom = zoom;
  ipcRenderer.send('pilotdeck:zoom-changed');
});

type RuntimeStatus = {
  phase: string;
  message: string;
  logPath?: string;
  error?: string;
  progress?: number;
  startedAt?: number;
  phaseStartedAt?: number;
};

contextBridge.exposeInMainWorld("pilotdeckDesktop", {
  platform: process.platform,
  companionEnabled: (value?: boolean) => ipcRenderer.invoke('pilotdeck:pico-preference', value),
  onCompanionEnabled: (listener: (enabled: boolean) => void) => {
    const receive = (_: IpcRendererEvent, enabled: boolean) => listener(enabled);
    ipcRenderer.on('pilotdeck:pico-enabled', receive);
    return () => ipcRenderer.off('pilotdeck:pico-enabled', receive);
  },
  publishCompanion: (activity: CompanionActivity | null) => ipcRenderer.invoke('pilotdeck:pico-activity', activity),
  onCompanionRead: (listener: (results: CompanionRead[], scope: string) => void) => {
    const receive = (_: IpcRendererEvent, results: CompanionRead[], scope: string) => listener(results, scope);
    ipcRenderer.on('pilotdeck:pico-read', receive);
    return () => ipcRenderer.off('pilotdeck:pico-read', receive);
  },
  onCompanionSubmit: (submit: (text: string, scope: string) => boolean) => {
    const receive = (_: IpcRendererEvent, id: string, text: string, scope: string) => {
      let success = false;
      try { success = submit(text, scope); }
      finally { void ipcRenderer.invoke('pilotdeck:pico-result', id, success).catch(() => {}); }
    };
    ipcRenderer.on('pilotdeck:pico-submit', receive);
    return () => ipcRenderer.off('pilotdeck:pico-submit', receive);
  },
  reconcileSystemNotifications: (value: { scope: string; ids: string[] }) => ipcRenderer.invoke('pilotdeck:notification-reconcile', value),
  dismissSystemNotification: (value: { scope: string; id: string }) => ipcRenderer.invoke('pilotdeck:notification-dismiss', value),
  onSystemNotificationDismiss: (callback: (value: { scope: string; id: string }) => void) => {
    const listener = (_event: IpcRendererEvent, value: { scope: string; id: string }) => callback(value);
    ipcRenderer.on('pilotdeck:notification-dismissed', listener);
    return () => ipcRenderer.off('pilotdeck:notification-dismissed', listener);
  },
  getUninstallStatus: () => ipcRenderer.invoke('pilotdeck:uninstall-status') as Promise<{ supported: boolean }>,
  uninstall: () => ipcRenderer.invoke('pilotdeck:uninstall') as Promise<{ canceled: boolean }>,
  getNotificationStatus: () => ipcRenderer.invoke('pilotdeck:notification-status'),
  setNotificationPreferences: (value: NotificationPreferences) => ipcRenderer.invoke('pilotdeck:notification-preferences', value),
  showNotification: (value: SystemNotification) => ipcRenderer.invoke('pilotdeck:notification-show', value),
  recordTaskReminder: (value: SystemNotification) => ipcRenderer.invoke('pilotdeck:notification-reminder', value),
  setNotificationScope: (scope: string | null) => ipcRenderer.invoke('pilotdeck:notification-scope', scope),
  openNotificationSettings: () => ipcRenderer.invoke('pilotdeck:notification-settings'),
  onNotificationNavigate: (callback: (data: SystemNotification['data']) => void) => {
    const listener = (_event: IpcRendererEvent, data: SystemNotification['data']) => callback(data);
    ipcRenderer.on('pilotdeck:notification-navigate', listener);
    return () => ipcRenderer.off('pilotdeck:notification-navigate', listener);
  },
  // Zoom roles in the application menu drive these; the renderer polls the
  // factor on window resize to show transient feedback (webFrame has no events).
  getZoomFactor: () => webFrame.getZoomFactor(),
  resetZoom: () => {
    webFrame.setZoomLevel(0);
  },
  setMenuState: (state: DesktopMenuState) => ipcRenderer.invoke("pilotdeck:menu-state", state),
  onCommand: (callback: (command: DesktopCommand) => void) => {
    const listener = (_event: IpcRendererEvent, command: DesktopCommand) => callback(command);
    ipcRenderer.on("pilotdeck:command", listener);
    return () => ipcRenderer.off("pilotdeck:command", listener);
  },
  getLayout: () => ipcRenderer.invoke('pilotdeck:get-layout'),
  setLayout: (patch: Record<string, string>) => ipcRenderer.invoke('pilotdeck:set-layout', patch),
  getAppearance: () => ipcRenderer.sendSync("pilotdeck:get-appearance") as DesktopAppearance | null,
  getAppearanceCapabilities: () => ipcRenderer.invoke('pilotdeck:appearance-capabilities') as Promise<{ hardwareAcceleration: boolean }>,
  setAppearance: (value: Partial<DesktopAppearance>) => ipcRenderer.invoke("pilotdeck:set-appearance", value),
  saveAppearanceImage: (bytes: Uint8Array) => ipcRenderer.invoke('pilotdeck:save-appearance-image', bytes),
  readAppearanceImage: (id: string) => ipcRenderer.invoke('pilotdeck:read-appearance-image', id),
  deleteAppearanceImage: (id: string) => ipcRenderer.invoke('pilotdeck:delete-appearance-image', id),
  checkUpdates: () => ipcRenderer.invoke("pilotdeck:update-check"),
  getUpdateStatus: () => ipcRenderer.invoke("pilotdeck:update-status"),
  startUpdate: () => ipcRenderer.invoke("pilotdeck:update-start"),
  cancelUpdate: () => ipcRenderer.invoke("pilotdeck:update-cancel"),
  pauseUpdate: () => ipcRenderer.invoke("pilotdeck:update-pause"),
  resumeUpdate: () => ipcRenderer.invoke("pilotdeck:update-resume"),
  getRuntimeInfo: () => ipcRenderer.invoke("pilotdeck:get-runtime-info"),
  getRuntimeStatus: () => ipcRenderer.sendSync('pilotdeck:get-runtime-status') as RuntimeStatus | null,
  saveRuntimeLogs: () => ipcRenderer.invoke('pilotdeck:save-runtime-logs') as Promise<{ canceled: boolean }>,
  getAboutInfo: () => ipcRenderer.invoke("pilotdeck:about-info"),
  onRuntimeStatus: (callback: (status: RuntimeStatus) => void) => {
    const listener = (_event: IpcRendererEvent, status: RuntimeStatus) => callback(status);
    ipcRenderer.on("pilotdeck:runtime-status", listener);
    return () => ipcRenderer.off("pilotdeck:runtime-status", listener);
  },
  retryRuntime: () => ipcRenderer.invoke("pilotdeck:retry-runtime"),
  openRuntimeLog: () => ipcRenderer.invoke("pilotdeck:open-runtime-log"),
  pickFolder: (initialPath?: string) => ipcRenderer.invoke('pilotdeck:pick-folder', initialPath) as Promise<string | null>,
  pickSshIdentity: () => ipcRenderer.invoke('pilotdeck:pick-ssh-identity') as Promise<string | null>,
  openDirectory: (directory: string) => ipcRenderer.invoke('pilotdeck:open-directory', directory) as Promise<boolean>,
  pickFiles: (request: FilePickerRequest) => ipcRenderer.invoke('pilotdeck:pick-files', request) as Promise<FilePickerResult>,
});
