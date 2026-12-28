import { expect } from '@playwright/test';

// Composite actual ancestor surfaces, including transparent menu rows. Raster
// gradient endpoint contrast is covered separately by appearancePalette tests.
async function contrast(locator, pseudo = null) {
  return locator.evaluate((element, pseudo) => {
    // React can replace the matched node between selection and evaluation.
    // Return a failing sample so expect.poll measures the new node on its next pass.
    if (!element.isConnected) return 0;
    const rgb = value => {
      const channels = value.match(/[\d.]+/g).map(Number);
      // Chromium serializes color-mix(in srgb, ...) using unit-range channels.
      return value.startsWith('color(srgb ')
        ? channels.map((channel, i) => i < 3 ? channel * 255 : channel)
        : channels;
    };
    const blend = (fg, bg) => fg.slice(0, 3).map((c, i) => c * (fg[3] ?? 1) + bg[i] * (1 - (fg[3] ?? 1)));
    const lum = color => color.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
    const chain = []; for (let e = element; e; e = e.parentElement) chain.unshift(rgb(getComputedStyle(e).backgroundColor));
    const background = chain.reduce((bg, fg) => blend(fg, bg), [255, 255, 255]);
    const foreground = blend(rgb(getComputedStyle(element, pseudo).color), background);
    const a = lum(foreground), b = lum(background);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }, pseudo);
}

export async function token(page, name) {
  return page.evaluate(name => {
    const probe = document.createElement('span'); probe.style.color = `var(${name})`;
    document.body.append(probe); const color = getComputedStyle(probe).color; probe.remove(); return color;
  }, name);
}

export async function readable(locator, label, pseudo) {
  await expect.poll(() => contrast(locator, pseudo), { message: label }).toBeGreaterThanOrEqual(4.5);
}
