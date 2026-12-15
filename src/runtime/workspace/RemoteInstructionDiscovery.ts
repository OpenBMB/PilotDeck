import { posix } from "node:path";
import { InstructionDiscovery, type InstructionLayer } from "../../context/instructions/InstructionDiscovery.js";
import type { SshWorkspace } from "./SshWorkspace.js";

export class RemoteInstructionDiscovery extends InstructionDiscovery {
  constructor(projectKey: string, pilotHome: string, private readonly workspace: SshWorkspace) { super(projectKey, projectKey, pilotHome); }
  override async discover(signal?: AbortSignal): Promise<InstructionLayer[]> {
    const layers = await super.discover(signal);
    layers.push({ scope: "project", path: "PilotDeck workspace location", content: `This project's files and programs are on the Linux SSH server ${this.workspace.connection.profile.name}, directory ${this.workspace.location.rootPath}. Workspace tools already execute there. Do not open SSH again to access this project. For long jobs use task_create and retain the task ID. Check task_list or task_output before starting a replacement. An external screen or tmux shell can survive a failed command. Verify the child process and exit status. After an SSH timeout, reconcile task state before retrying a mutation. Desktop/browser tools remain on the user's computer. A web service listening on remote localhost is not directly available to the desktop browser; the user can map it through the project's Ports menu and use the assigned local port. Installed integrations, skills and hooks remain managed on the desktop; their local programs and paths are not automatically installed on the server. execute_code and channel attachment delivery are unavailable for remote workspace files. Deliver files by their workspace-relative path so the user can open/download them from the Files pane.` });
    const paths: [InstructionLayer["scope"], string][] = [["project", "PILOTDECK.md"], ["project", ".pilotdeck/PILOTDECK.md"]];
    const rules = await this.workspace.list(".pilotdeck/rules", signal).catch(error => { if (/No such file|os error 2\b/.test(String(error))) return []; throw error; });
    for (const rule of rules.filter(e => e.type === "file" && e.name.endsWith(".md")).slice(0, 100)) paths.push(["project-rules", `.pilotdeck/rules/${rule.name}`]);
    paths.push(["local", "PILOTDECK.local.md"]);
    let budget = 128_000;
    for (const [scope, path] of paths) {
      signal?.throwIfAborted();
      const file = await this.workspace.read(path, signal).catch(error => { if (/No such file|os error 2\b/.test(String(error))) return undefined; throw error; });
      if (!file) continue;
      const content = file.bytes.toString("utf8");
      if (content.length > budget) throw new Error("Remote project instructions exceed the 128 KB budget.");
      budget -= content.length; layers.push({ scope, path: posix.join(this.workspace.location.rootPath, path), content });
    }
    return layers;
  }
}
