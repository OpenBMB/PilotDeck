import type { FileVersion } from "./types.js";

/** Workspace data only. Checkpoint records and immutable objects remain host-owned. */
export interface CheckpointWorkspace {
  resolve(relative: string): Promise<string>;
  capture(relative: string): Promise<{ version: FileVersion; content?: Uint8Array }>;
  entries(relative: string): Promise<Array<{ name: string; directory: boolean }>>;
  apply(relative: string, version: FileVersion, content?: Uint8Array): Promise<void>;
}
