import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

// Match iconutil for the non-Retina 16px and 32px slots. Some macOS readers
// interpret PNGs in the older icp4/icp5 slots as raw pixels. ICNS uses planar
// ARGB here. Literal runs encode up to 128 samples with a length-minus-one prefix.
async function smallIconArgb(png) {
  const rgba = await sharp(png).ensureAlpha().raw().toBuffer();
  const bytes = [];
  for (const channel of [3, 0, 1, 2]) {
    for (let offset = 0; offset < rgba.length; offset += 4 * 128) {
      const count = Math.min(128, (rgba.length - offset) / 4);
      bytes.push(count - 1);
      for (let i = 0; i < count; i++) bytes.push(rgba[offset + 4 * i + channel]);
    }
  }
  return Buffer.concat([Buffer.from('ARGB'), Buffer.from(bytes)]);
}

export async function writeIcns(source, destination) {
  const entries = [['ic04', 16], ['ic05', 32], ['ic07', 128], ['ic08', 256],
    ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]];
  const rendered = new Map();
  const chunks = [];
  for (const [type, size] of entries) {
    if (!rendered.has(size)) {
      // A renderer can supply optically simplified artwork for the smaller sizes.
      const png = typeof source === 'function' ? await source(size) : await sharp(source).resize(size, size).png().toBuffer();
      rendered.set(size, png);
    }
    const png = rendered.get(size);
    const payload = type === 'ic04' || type === 'ic05' ? await smallIconArgb(png) : png;
    const header = Buffer.alloc(8); header.write(type); header.writeUInt32BE(payload.length + 8, 4);
    chunks.push(header, payload);
  }
  const content = Buffer.concat(chunks);
  const header = Buffer.alloc(8); header.write('icns'); header.writeUInt32BE(content.length + 8, 4);
  writeFileSync(destination, Buffer.concat([header, content]));
}
