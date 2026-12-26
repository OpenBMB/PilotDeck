import type { BrowserWindow, Display, Rectangle, Screen } from 'electron';
import { readDeviceFile, writeDeviceFile } from './deviceStorage';

type WindowState = {
  bounds: Rectangle;
  displayId: number;
  workArea: Rectangle;
  maximized: boolean;
  zoom?: number;
};

function rectangle(value: unknown): value is Rectangle {
  if (!value || typeof value !== 'object') return false;
  const { x, y, width, height } = value as Rectangle;
  return [x, y, width, height].every(Number.isSafeInteger) && width > 0 && height > 0;
}

function validZoom(value: unknown): value is number {
  return typeof value === 'number' && value >= 0.25 && value <= 5;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(n, max));
}

// Electron reports bounds and work areas in device-independent pixels.
export function restoreWindow(value: unknown, displays: Display[], primary: Display, wayland: boolean) {
  const saved = value as Partial<WindowState> | null;
  const bounds = rectangle(saved?.bounds) ? saved.bounds : null;
  const display = bounds && displays.find(item => item.id === saved?.displayId);
  const area = (display || primary).workArea;
  const minWidth = Math.min(960, area.width);
  const minHeight = Math.min(640, area.height);
  const width = clamp(bounds?.width ?? 1320, minWidth, area.width);
  const height = clamp(bounds?.height ?? 900, minHeight, area.height);
  const oldArea = saved?.workArea;
  const position = bounds && display && rectangle(oldArea) && !wayland ? {
    x: area.x + clamp(bounds.x - oldArea.x, 0, area.width - width),
    y: area.y + clamp(bounds.y - oldArea.y, 0, area.height - height),
  } : {};
  return {
    restoring: !!bounds,
    options: { width, height, minWidth, minHeight, ...position },
    maximized: !!bounds && saved?.maximized === true,
    zoom: validZoom(saved?.zoom) ? saved.zoom : undefined,
  };
}

export function prepareWindow(directory: string, screen: Screen, wayland: boolean) {
  const file = 'window-state.json';
  let saved: unknown;
  try {
    saved = readDeviceFile(directory, file);
  } catch (error) {
    console.warn('Window state unavailable', error);
  }
  const initial = restoreWindow(saved, screen.getAllDisplays(), screen.getPrimaryDisplay(), wayland);

  function track(win: BrowserWindow) {
    let zoom = initial.zoom;
    let maximized = initial.maximized;
    const { width, height, x, y } = initial.options;
    const created = win.getBounds();
    let bounds = { width, height, x: x ?? created.x, y: y ?? created.y };
    let restoreTimer: ReturnType<typeof setTimeout> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastWrite = '';
    let shown = false;
    let fullscreen = false;
    const contents = win.webContents;
    const runtimeLoaded = () => !contents.isDestroyed() && contents.getURL().startsWith('http://127.0.0.1:');

    // Ignore the data: startup screen. Chromium zoom alone is origin-specific.
    let zoomReady = false;
    const restoreZoom = () => {
      if (!runtimeLoaded()) return;
      if (zoom !== undefined) contents.setZoomFactor(zoom);
      zoomReady = true;
      contents.off('dom-ready', restoreZoom);
      schedule();
    };
    contents.on('dom-ready', restoreZoom);
    contents.ipc.on('pilotdeck:zoom-changed', schedule);

    function flush() {
      clearTimeout(timer);
      if (!shown || win.isDestroyed()) return;
      try {
        if (!restoreTimer && !fullscreen && !win.isFullScreen() && !win.isMinimized()) {
          maximized = win.isMaximized();
          if (!maximized) bounds = win.getNormalBounds();
        }
        const currentZoom = zoomReady && runtimeLoaded() ? contents.getZoomFactor() : undefined;
        if (validZoom(currentZoom)) zoom = currentZoom;
        const display = screen.getDisplayMatching(bounds);
        const state: WindowState = { bounds, displayId: display.id, workArea: display.workArea, maximized, zoom };
        const serialized = JSON.stringify(state);
        if (serialized === lastWrite) return;
        writeDeviceFile(directory, file, state);
        lastWrite = serialized;
      } catch (error) {
        console.warn('Could not save window state', error);
      }
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(flush, 250);
    }
    // Under fractional DPI, Windows rounds the initial frame and setBounds
    // differently. Correct rounding without accumulating it on each restart.
    function restoreWindowsFrame() {
      const target = { ...bounds };
      for (let attempt = 0; attempt < 3; attempt++) {
        win.setBounds(target);
        const actual = win.getBounds();
        if (actual.width === width && actual.height === height) break;
        target.width = Math.max(initial.options.minWidth, target.width + width - actual.width);
        target.height = Math.max(initial.options.minHeight, target.height + height - actual.height);
      }
    }

    // Mutter can auto-maximize a large window when mapping it, then substitute
    // a smaller restore size. Let the compositor finish before restoring size.
    function restoreLinuxSize(mapping = false) {
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(() => {
        restoreTimer = undefined;
        if (win.isDestroyed() || !win.isVisible() || win.isFullScreen() || win.isMinimized()) return;
        if (win.isMaximized()) {
          if (mapping) win.unmaximize();
        } else if (wayland) win.setSize(bounds.width, bounds.height);
        else win.setBounds(bounds);
      }, 80);
    }

    win.on('show', () => {
      const first = !shown;
      shown = true;
      if (first && initial.restoring && process.platform === 'win32') restoreWindowsFrame();
      if (first && initial.maximized) win.maximize();
      else if (process.platform === 'linux' && (first ? initial.restoring : wayland && !maximized)) {
        // On Wayland, 'show' can precede the first compositor configuration
        // by an arbitrary interval. Focus follows that configuration.
        if (wayland && first && !win.isFocused()) {
          const mapped = () => {
            win.off('focus', mapped);
            restoreLinuxSize(true);
          };
          win.once('focus', mapped);
          restoreTimer = setTimeout(mapped, 500);
        } else restoreLinuxSize(true);
      }
      schedule();
    });
    win.on('move', schedule);
    win.on('resize', schedule);
    // A resize can still be waiting for its debounced write when the user
    // maximizes or minimizes. Electron keeps the last normal frame available.
    function captureNormalFrame() {
      if (!maximized && !restoreTimer && !fullscreen && !win.isFullScreen()) {
        bounds = win.getNormalBounds();
      }
    }
    win.on('minimize', captureNormalFrame);
    win.on('maximize', () => {
      captureNormalFrame();
      if (!restoreTimer && !fullscreen) maximized = true;
      schedule();
    });
    win.on('unmaximize', () => {
      maximized = false;
      if (process.platform === 'linux' && !fullscreen) restoreLinuxSize();
      schedule();
    });
    win.on('enter-full-screen', () => { fullscreen = true; });
    win.on('leave-full-screen', () => { fullscreen = false; schedule(); });
    win.on('hide', flush);
    win.on('close', flush);
    win.on('session-end', flush);
    win.once('closed', () => { clearTimeout(timer); clearTimeout(restoreTimer); });
  }
  return { options: initial.options, track };
}
