import { posix } from "node:path";
import { InstructionDiscovery, type InstructionLayer } from "../../context/instructions/InstructionDiscovery.js";
import type { ContextDiagnostic } from "../../context/protocol/types.js";
import { awaitWithAbort } from "../abort.js";
import type { SshWorkspace } from "./SshWorkspace.js";

type Snapshot = { version: string; entries?: { path: string; content: string }[] };
const INSTRUCTION_TIMEOUT_MS = 2_000;

export class RemoteInstructionDiscovery extends InstructionDiscovery {
  // Per session and workspace. Never use a snapshot without Worker validation,
  // even after a reconnect to the same host and directory.
  private cached?: { version: string; layers: InstructionLayer[] };

  constructor(projectKey: string, pilotHome: string, private readonly workspace: SshWorkspace) { super(projectKey, projectKey, pilotHome); }
  override async discover(signal?: AbortSignal, report?: (warning: ContextDiagnostic) => void): Promise<InstructionLayer[]> {
    const layers = await super.discover(signal);
    layers.push({ scope: "project", path: "PilotDeck workspace location", content: `This project's files and programs are on the Linux SSH server ${this.workspace.connection.profile.name}, directory ${this.workspace.location.rootPath}. Workspace tools already execute there. Do not open SSH again to access this project. For long jobs use task_create and retain the task ID. Check task_list or task_output before starting a replacement. An external screen or tmux shell can survive a failed command. Verify the child process and exit status. After an SSH timeout, reconcile task state before retrying a mutation. Desktop/browser tools remain on the user's computer. A web service listening on remote localhost is not directly available to the desktop browser; the user can map it through Port forwarding in the project's SSH connection menu and use the assigned local port. Installed integrations, skills and hooks remain managed on the desktop; their local programs and paths are not automatically installed on the server. execute_code and channel attachment delivery are unavailable for remote workspace files. Deliver files by their workspace-relative path so the user can open/download them from the Files pane.` });
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), INSTRUCTION_TIMEOUT_MS);
    const request = signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal;
    try {
      const cached = this.cached;
      const snapshot = await awaitWithAbort(request, () => this.workspace.call<Snapshot>(
        "fs.instructions", { known: cached?.version }, { signal: request },
      ));
      request.throwIfAborted();
      if (snapshot.entries) {
        const remote = snapshot.entries.map(({ path, content }): InstructionLayer => ({
          scope: path === "PILOTDECK.local.md" ? "local" : path.startsWith(".pilotdeck/rules/") ? "project-rules" : "project",
          path: posix.join(this.workspace.location.rootPath, path), content,
        }));
        this.cached = { version: snapshot.version, layers: remote };
        layers.push(...remote);
      } else if (cached && cached.version === snapshot.version) {
        layers.push(...cached.layers);
      } else {
        throw new Error("Missing remote instruction snapshot.");
      }
    } catch {
      signal?.throwIfAborted();
      const timedOut = deadline.signal.aborted;
      report?.({
        code: timedOut ? "remote_instructions_timeout" : "instruction_discovery_failed",
        severity: "warning",
        message: timedOut
          ? `Remote project instruction check timed out after ${INSTRUCTION_TIMEOUT_MS}ms.`
          : "Remote project instructions could not be verified.",
      });
      layers.push({ scope: "project", path: "Remote instruction status",
        content: "Remote project instructions could not be verified. Check the project's instructions before making changes." });
    } finally {
      clearTimeout(timer);
    }
    return layers;
  }
}
