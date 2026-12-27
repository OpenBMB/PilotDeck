// Only the dedicated suite requires the binary. General backend discovery can run without Rust.
import { accessSync, constants, statSync } from 'node:fs';
import { resolve } from 'node:path';

const binary = resolve(process.env.PILOTDECK_TEST_WORKER_BINARY ?? 'packages/remote-worker/target/release/pilotdeck-worker');
try {
  if (!statSync(binary).isFile()) throw new Error('Expected a file');
  accessSync(binary, constants.X_OK);
} catch (cause) {
  throw new Error(`Worker is missing or not executable: ${binary}. Build packages/remote-worker or set PILOTDECK_TEST_WORKER_BINARY.`, { cause });
}
process.env.PILOTDECK_TEST_WORKER_BINARY = binary;
