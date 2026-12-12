import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Shared by afterPack and the installed client. Windows can retain the bitmap
// for a registered IconUri even when the file at that address was replaced.
export function notificationIconPath(png: string): string {
  const hash = createHash('sha256').update(readFileSync(png)).digest('hex').slice(0, 16);
  return path.join(path.dirname(png), `notification-${hash}.png`);
}
