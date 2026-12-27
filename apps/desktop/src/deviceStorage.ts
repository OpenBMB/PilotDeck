import fs from 'node:fs';
import path from 'node:path';

export function readDeviceFile(directory: string, name: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export function writeDeviceFile(directory: string, name: string, value: unknown) {
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, name);
  fs.writeFileSync(file + '.tmp', JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}
