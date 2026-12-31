import type { DesktopCommand, DesktopMenuState } from "../../shared/desktopCommands";
import type { CompanionActivity, CompanionRead } from '../../shared/companion';
import type { DesktopUpdateCheck, DesktopUpdateState } from "../utils/desktopUpdates";
import type { LightAppearance } from '../lib/lightAppearance';
import type { InterfacePreferences } from '../lib/interfacePreferences';
import type { DesktopAboutInfo } from '../utils/desktopAbout';
import type { NotificationPreferences, SystemNotification, DesktopNotificationStatus } from '../../shared/notifications';
export {};

declare global {
  interface Window {
    __pilotdeckStartupState?: { phase: string; progress?: number; startedAt?: number; phaseStartedAt?: number; completed?: boolean };
    __pilotdeckStartupUpdate?: (state: NonNullable<Window['__pilotdeckStartupState']> & { language?: string; leaving?: boolean; error?: string; logPath?: string }) => void;
    __pilotdeckStartupCleanup?: () => void;
    __ROUTER_BASENAME__?: string;
    refreshProjects?: () => void | Promise<void>;
    openSettings?: (tab?: string) => void;
    // Returns true if a project matching the given name was found and the
    // app navigated to it; false otherwise so callers (e.g. chat slash
    // command handler) can surface a friendly "not found" message.
    switchProject?: (projectName: string) => boolean;
    pilotdeckDesktop?: {
      platform?: string;
      companionEnabled?: (value?: boolean) => Promise<boolean>;
      onCompanionEnabled?: (listener: (enabled: boolean) => void) => () => void;
      publishCompanion?: (activity: CompanionActivity | null) => Promise<void>;
      onCompanionRead?: (listener: (results: CompanionRead[], scope: string) => void) => () => void;
      onCompanionSubmit?: (listener: (text: string, scope: string) => boolean) => () => void;
      reconcileSystemNotifications?: (value: { scope: string; ids: string[] }) => Promise<void>;
      dismissSystemNotification?: (value: { scope: string; id: string }) => Promise<void>;
      onSystemNotificationDismiss?: (callback: (value: { scope: string; id: string }) => void) => () => void;
      getUninstallStatus?: () => Promise<{ supported: boolean }>;
      uninstall?: () => Promise<{ canceled: boolean }>;
      getRuntimeStatus?: () => { phase: string; message: string; progress?: number; startedAt?: number; phaseStartedAt?: number; logPath?: string; error?: string } | null;
      saveRuntimeLogs?: () => Promise<{ canceled: boolean }>;
      getNotificationStatus?: () => Promise<DesktopNotificationStatus & { preferences: NotificationPreferences }>;
      setNotificationPreferences?: (value: NotificationPreferences) => Promise<NotificationPreferences>;
      showNotification?: (value: SystemNotification) => Promise<boolean>;
      recordTaskReminder?: (value: SystemNotification) => Promise<boolean>;
      setNotificationScope?: (scope: string | null) => Promise<void>;
      openNotificationSettings?: () => Promise<boolean>;
      onNotificationNavigate?: (callback: (data: SystemNotification['data']) => void) => () => void;
      getZoomFactor?: () => number;
      resetZoom?: () => void;
      getAboutInfo?: () => Promise<DesktopAboutInfo>;
      setMenuState?: (state: DesktopMenuState) => Promise<void>;
      onCommand?: (callback: (command: DesktopCommand) => void) => () => void;
      getLayout?: () => Promise<Record<string, string>>;
      setLayout?: (patch: Record<string, string>) => Promise<void>;
      getAppearance?: () => { language: "en" | "zh-CN"; themeMode: "light" | "dark" | "system"; lightAppearance?: LightAppearance; interfacePreferences?: InterfacePreferences } | null;
      setAppearance?: (value: { language?: "en" | "zh-CN"; themeMode?: "light" | "dark" | "system"; lightAppearance?: LightAppearance; interfacePreferences?: InterfacePreferences }) => Promise<void>;
      getAppearanceCapabilities?: () => Promise<{ hardwareAcceleration: boolean }>;
      saveAppearanceImage?: (bytes: Uint8Array) => Promise<string>;
      readAppearanceImage?: (id: string) => Promise<Uint8Array | string>;
      deleteAppearanceImage?: (id: string) => Promise<void>;
      checkUpdates: () => Promise<DesktopUpdateCheck>;
      getUpdateStatus: () => Promise<DesktopUpdateState>;
      startUpdate: () => Promise<DesktopUpdateState>;
      cancelUpdate: () => Promise<DesktopUpdateState>;
      pauseUpdate: () => Promise<DesktopUpdateState>;
      resumeUpdate: () => Promise<DesktopUpdateState>;
      getRuntimeInfo: () => Promise<{
        serverPort: number;
        gatewayPort: number;
        gateway:
          | { state: 'stopped' | 'starting' | 'ready' }
          | { state: 'error'; error: string };
        runtimeRoot: string;
        logPath: string;
      } | null>;
      onRuntimeStatus: (callback: (status: {
        phase: string;
        message: string;
        logPath?: string;
        error?: string;
        progress?: number;
        startedAt?: number;
        phaseStartedAt?: number;
      }) => void) => () => void;
      retryRuntime: () => Promise<void>;
      openRuntimeLog: () => Promise<void>;
      pickFolder?: (initialPath?: string) => Promise<string | null>;
      pickSshIdentity?: () => Promise<string | null>;
      openDirectory?: (directory: string) => Promise<boolean>;
      pickFiles?: (request: { inputId: string; accept: string; multiple: boolean; directory: boolean }) => Promise<'selected' | 'canceled' | 'busy'>;
    };
  }

  interface EventSourceEventMap {
    result: MessageEvent;
    progress: MessageEvent;
    done: MessageEvent;
  }
}
