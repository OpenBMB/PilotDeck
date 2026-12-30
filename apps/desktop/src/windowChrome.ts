import type { BrowserWindowConstructorOptions, Input } from 'electron';
import { isCustomizedLightAppearance, normalizeLightAppearance } from './lightAppearance';
import { deriveAppearanceColors } from './appearancePalette';

/** Only plain platform Find/Bold shortcuts belong to the focused renderer. */
export function isRendererEditingShortcut(platform: NodeJS.Platform, input: Pick<Input, 'key' | 'control' | 'meta' | 'alt' | 'shift' | 'isComposing'>): boolean {
  const modifier = platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta;
  return modifier && !input.alt && !input.shift && !input.isComposing
    && ['b', 'f'].includes(input.key.toLowerCase());
}

export const WINDOWS_CAPTION_HEIGHT = 42;
export const MAC_CAPTION_HEIGHT = 48;
export const WINDOWS_MENUS = [
  { id: 'menu-edit', en: 'Edit', zh: '编辑', key: 'e' },
  { id: 'menu-help', en: 'Help', zh: '帮助', key: 'h' },
] as const;

/** Native buttons and HTML caption share fills. The default Windows light
 * caption is transparent so the original viewport gradient continues behind it.
 * Dark mode keeps the caption transparent as well: the canvas paints a graphite
 * plane with corner glows, and a flat opaque strip would cut a visible band
 * across the top-right glow.
 *
 * nativeOverlayColor is always transparent on Windows/Linux — the HTML caption
 * paints its own full-width background (with a bottom border that spans edge
 * to edge), and the native overlay only contributes the three window buttons. */
export function windowPalette(dark: boolean, platform: NodeJS.Platform = process.platform, lightAppearance?: unknown) {
  // Dark captions use the 8-digit transparent hex rather than the CSS keyword:
  // the value is forwarded to setTitleBarOverlay, which only parses hex colors.
  const darkCaption = '#00000000';
  const palette = { background: dark ? '#111218' : '#ffffff', caption: platform === 'win32' || platform === 'linux' ? (dark ? darkCaption : '#F4F0FE') : (dark ? darkCaption : '#F4F0FE'), symbol: dark ? '#e5e5e5' : '#262626' };
  const appearance = normalizeLightAppearance(lightAppearance);
  if (dark || isCustomizedLightAppearance(appearance)) {
    const colors = deriveAppearanceColors(appearance, dark);
    return { background: colors.background, caption: dark ? darkCaption : colors.sidebar, symbol: colors.ink };
  }
  return palette;
}

/** Returns the native titleBarOverlay `color` argument. Transparent on
 * Windows/Linux so the HTML caption underneath remains fully visible — including
 * its bottom border, which now runs edge-to-edge across the title bar. */
export function nativeOverlayColor(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' || platform === 'linux' ? '#00000000' : 'transparent';
}
export function windowChromeOptions(platform: NodeJS.Platform, dark: boolean, lightAppearance?: unknown): BrowserWindowConstructorOptions {
  const palette = windowPalette(dark, platform, lightAppearance);
  return {
    backgroundColor: palette.background,
    ...(platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 } } : {}),
    ...(platform === 'win32' || platform === 'linux' ? { titleBarStyle: 'hidden', titleBarOverlay: {
      height: WINDOWS_CAPTION_HEIGHT, color: nativeOverlayColor(platform), symbolColor: palette.symbol,
    } } : {}),
  };
}
