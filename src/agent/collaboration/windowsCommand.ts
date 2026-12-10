import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const helperName = "pilotdeck-command-sandbox.exe";
export function windowsHelper() {
  // Resolve against the installed application, never the user project or PATH.
  const here = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(here, "../../..");
  const root =
    basename(moduleRoot) === "dist" ? dirname(moduleRoot) : moduleRoot;
  const helper = join(root, "resources", "command-sandbox", helperName);
  return existsSync(helper) ? helper : "";
}

export async function runWindowsCommand(
  dir: string,
  command: string,
  signal?: AbortSignal,
) {
  const helper = windowsHelper();
  if (!helper) throw new Error("Windows sandbox helper is unavailable.");
  signal?.throwIfAborted();
  const privateDir = join(dir, ".tmp");
  await copyFile(process.execPath, join(privateDir, "node.exe"));
  if (command.includes("\0")) throw new Error("Invalid Windows command.");
  // Keep model input out of the broker's own argument parser. CreateProcessW
  // receives a Unicode command line for single commands, including quoted paths.
  const multiline = /[\r\n]/.test(command.trim());
  const script = multiline ? ".tmp\\command.cmd" : ".tmp\\command.utf16";
  const body = multiline
    ? command.replace(/\r?\n/g, "\r\n") + "\r\nexit %errorlevel%\r\n"
    : command.trim();
  await writeFile(join(dir, script), body, {
    flag: "wx",
    encoding: multiline ? "utf8" : "utf16le",
  });
  const id = randomUUID();
  const receipt = dir + "." + id + ".done";
  try {
    const status = await new Promise<{ code: number | null; output: string }>(
      (resolveResult, reject) => {
        const child = spawn(
          helper,
          [dir, script, "PilotDeck.Task." + id, String(process.pid), receipt],
          {
            // libuv kills non-detached child processes when its Windows Job closes.
            // The broker watches our process handle and must survive long enough to drain its own Job.
            detached: true,
            cwd: dirname(helper),
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true,
          },
        );
        let output = "";
        const capture = (chunk: Buffer) => {
          output = (output + chunk.toString()).slice(-16000);
        };
        child.stdout.on("data", capture);
        child.stderr.on("data", capture);
        const cancel = () => child.stdin.end("cancel");
        child.stdin.on("error", () => {
          /* helper already exited */
        });
        signal?.addEventListener("abort", cancel, { once: true });
        if (signal?.aborted) cancel();
        child.once("error", reject);
        child.once("close", (code) => {
          signal?.removeEventListener("abort", cancel);
          resolveResult({ code, output });
        });
      },
    );
    signal?.throwIfAborted();
    // Only the broker can write this receipt, after the entire job has stopped.
    if ((await readFile(receipt, "utf8").catch(() => "")) !== "done")
      throw new Error(
        "Windows sandbox setup or output validation failed. " +
          status.output.replaceAll(dir, "/workspace").slice(-1000),
      );
    return {
      passed: status.code === 0,
      log:
        "Exit " +
        status.code +
        "\n" +
        status.output
          .replaceAll(dir, "/workspace")
          .replaceAll(dir.replaceAll("\\", "/"), "/workspace"),
    };
  } finally {
    await rm(receipt, { force: true });
  }
}
