import sharp from 'sharp';
import { require as requireTS } from 'tsx/cjs/api';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { picoMark, wordmarkSvg } = requireTS('../src/brand.ts', import.meta.url);

// At 16–24 px larger eyes and solid lenses survive downsampling.
const compactMark = `
  <path fill="#FF6043" d="M11 273Q65 289 127 269L338 260C337 328 221 369 123 338Q64 364 5 334L42 315Z"/>
  <path fill="#0B2353" d="M45 198C40 99 100 36 187 26C280 15 337 60 357 145L352 218C350 273 288 306 223 315C147 325 87 307 62 265Z"/>
  <path fill="#3877EF" d="M37 181C35 93 103 18 189 9C273 0 347 39 363 132L345 146C315 79 260 68 189 78C124 88 72 110 51 180Z"/>
  <path fill="#2459C8" d="M45 167C21 169 7 207 14 239C20 266 43 279 66 279C76 279 82 272 80 261L69 194Q64 165 45 167Z"/>
  <path fill="#2459C8" d="M354 127C374 119 397 144 400 182C403 218 389 245 362 250C355 251 351 247 350 239L340 160Q336 134 354 127Z"/>
  <path fill="#FFFBEB" d="M205 148C228 101 298 96 332 142C350 166 358 206 345 239C332 272 293 295 232 304C171 313 119 307 92 281C63 253 65 201 88 168C114 131 165 113 205 148Z"/>
  <ellipse cx="153" cy="204" rx="21" ry="28" transform="rotate(-10 153 204)" fill="#0B2353"/>
  <ellipse cx="275" cy="184" rx="21" ry="28" transform="rotate(-10 275 184)" fill="#0B2353"/>
  <path fill="#FFA713" d="M186 227Q207 197 220 200Q237 199 256 216Q245 243 226 252Q204 249 186 227Z"/>
  <path fill="#FFBD43" d="M155 84Q190 65 220 71L225 92Q189 90 161 108Z"/>
  <g transform="translate(121 100) rotate(-21)">
    <ellipse rx="71" ry="54" fill="#FFBD43"/>
    <ellipse rx="50" ry="36" fill="#123565"/>
  </g>
  <g transform="translate(262 67) rotate(-9)">
    <ellipse rx="70" ry="53" fill="#FFBD43"/>
    <ellipse rx="49" ry="35" fill="#123565"/>
  </g>`;

function skyIcon(size, { square = false, maskable = false, helper = false } = {}) {
  const placement = maskable ? 'translate(96 116) scale(.78)'
    : size < 28 ? 'translate(31 57) scale(1.1)' : 'translate(48 76)';
  // Distinguish the Computer Use helper in macOS permission prompts.
  const pointer = helper ? `
  <path d="M349 302L470 384L412 396L385 449Z" fill="#0B2353" stroke="white" stroke-width="15" stroke-linejoin="round"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512" role="img" aria-label="PilotDeck">
  <defs>
    <linearGradient id="picoSky" x1="30.53%" y1="-9.92%" x2="69.47%" y2="109.92%">
      <stop stop-color="#96C5FF"/>
      <stop offset=".65" stop-color="#CDE8FF"/>
      <stop offset="1" stop-color="#E6F2FF"/>
    </linearGradient>
    <clipPath id="picoCorners"><rect width="512" height="512" rx="${square ? 0 : 111}"/></clipPath>
  </defs>
  <g clip-path="url(#picoCorners)">
    <rect width="512" height="512" fill="url(#picoSky)"/>
    <g fill="#FFFFFF">
      <path d="M-20 129Q25 91 73 108C92 61 127 41 176 41Q190 2 243 -18H-20Z" opacity=".26"/>
      <path d="M-24 79Q13 57 50 68Q75 17 150 -8H-24Z" opacity=".49"/>
      <path d="M-25 453Q29 415 86 451Q149 429 207 479C255 460 303 444 359 448Q388 392 446 400Q466 352 542 349V530H-25Z" opacity=".51"/>
      <path d="M178 527Q262 472 331 492Q380 442 428 455Q459 401 534 411V533H178Z" opacity=".84"/>
${size >= 96 ? `      <path d="M-10 319C10 310 21 268 43 270C61 272 56 299 36 296C6 292 13 234 90 211C228 170 339 222 429 83" fill="none" stroke="#FFFFFF" stroke-width="3.1" stroke-dasharray="7 9" stroke-linecap="round" opacity=".84"/>
      <path d="M414 65L458 49L445 94L435 75Z"/>` : ''}
    </g>
  </g>
  <g transform="${placement}">${size < 28 ? compactMark : picoMark}
  </g>${pointer}
</svg>
`;
}

const raster = (svg, width) => sharp(Buffer.from(svg), { density: width === 1024 ? 144 : 72 })
  .resize(width).png().toBuffer();

export const renderIcon = (size, options) => raster(skyIcon(size, options), size);

// Match the visual weight of a 44px tile in Ubuntu's 48px launcher slot.
// Snap each transparent margin to whole pixels so the small icons stay sharp.
export async function renderLinuxLauncher(size) {
  const inset = Math.round(size / 24);
  const tile = await renderIcon(size - 2 * inset);
  return sharp(tile).extend({
    top: inset, right: inset, bottom: inset, left: inset,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  }).png().toBuffer();
}

// The classic macOS ICNS and Electron Dock API display the entire bitmap.
// Keep the 824px tile centered on a 1024px canvas, snapping small insets to pixels.
export async function renderMacIcon(size, options) {
  const inset = size === 16 ? 1 : Math.round(size * 100 / 1024);
  const tile = await renderIcon(size - 2 * inset, options);
  const background = { r: 0, g: 0, b: 0, alpha: 0 };
  const offset = Math.round(size * 10 / 1024);
  const padded = await sharp(tile).extend({
    left: inset, right: inset, top: inset + offset, bottom: inset - offset, background,
  }).png().toBuffer();
  if (!offset) return padded;

  // Cast a subtle shadow from the actual silhouette, leaving the sky and Pico intact.
  const shadow = await sharp(padded).blur(size * 12 / 1024)
    .linear([0, 0, 0, 0.16], [0, 0, 0, 0]).png().toBuffer();
  return sharp(shadow).composite([{ input: tile, left: inset, top: inset }]).png().toBuffer();
}

export async function writeBrandAssets(root) {
  const web = join(root, 'ui/public');
  const assets = join(root, 'ui/src/assets');
  const save = async (file, buffer) => writeFileSync(join(web, file), await buffer);
  writeFileSync(join(root, 'scripts/computer-use/icon.png'), await renderMacIcon(1024, { helper: true }));
  writeFileSync(join(web, 'logo.svg'), skyIcon(512));
  writeFileSync(join(web, 'favicon.svg'), skyIcon(16));
  await save('favicon.png', renderIcon(32));
  await save('pilotdeck-icon-128.png', renderIcon(128));
  for (const size of [128, 256]) await save(`logo-${size}.png`, renderIcon(size));

  // OS masks need opaque edges and extra breathing room around the scarf.
  for (const size of [72, 96, 128, 144, 152, 180, 192, 384, 512]) {
    await save(`icons/icon-${size}x${size}.png`, renderIcon(size, { square: size === 152 || size === 180 }));
  }
  for (const size of [192, 512]) {
    await save(`icons/maskable-${size}.png`, renderIcon(size, { square: true, maskable: true }));
  }
  const tray = readFileSync(join(root, 'apps/desktop/resources/icons/trayTemplate.svg'));
  await save('icons/badge.png', sharp(tray, { density: 384 }).png().toBuffer());

  // Preserve existing public URLs and source-install assets for older clients.
  await save('pilotdeck-logo-lockup-transparent.png', raster(wordmarkSvg(false), 844));
  for (const name of ['transparent', 'transparent-v2', 'compact']) {
    await save(`pilotdeck-p-mark-${name}.png`, renderIcon(name === 'compact' ? 128 : 512));
  }
  writeFileSync(join(assets, 'pilotdeck-logo.png'), await raster(wordmarkSvg(false), 844));
  writeFileSync(join(assets, 'pilotdeck-logo-white.png'), await raster(wordmarkSvg(true), 844));
}
