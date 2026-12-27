/** Execution location is independent of a tool resource's lifetime. */
export type WorkspaceLocation = { kind: "local"; rootPath: string } | { kind: "ssh"; connectionId: string; rootPath: string };
export type RemoteConnectionProfile = { id: string; name: string; host: string; port?: number; identityFile?: string; sessionRevision?: string };
export type RemoteProject = { version: 1; id: string; name: string; location: Extract<WorkspaceLocation, { kind: "ssh" }> };
export type WorkspaceEntry = { name: string; type: "file" | "directory" | "other"; size: number; mtimeMs: number; mode: number };
export type WorkspaceFile = { bytes: Buffer; version: string };
export type ProcessObservation = {
  processId: string; status: "running" | "exited"; exitCode: number | null;
  stdout: { data: string; nextOffset: number; truncated: boolean; hasMore: boolean };
  stderr: { data: string; nextOffset: number; truncated: boolean; hasMore: boolean };
};
export type ProcessOutputObservation = Pick<ProcessObservation, "processId" | "status" | "exitCode"> & {
  output: { data: string; nextOffset: number; totalBytes: number; truncated: boolean; hasMore: boolean };
};
export interface WorkspaceProvider {
  readonly location: WorkspaceLocation;
  list(path?: string): Promise<WorkspaceEntry[]>;
  read(path: string): Promise<WorkspaceFile>;
  write(path: string, bytes: Buffer, expectedVersion: string | null): Promise<{ version: string }>;
  mkdir(path: string): Promise<string>;
  stat(path: string): Promise<Omit<WorkspaceEntry, "name">>;
}
