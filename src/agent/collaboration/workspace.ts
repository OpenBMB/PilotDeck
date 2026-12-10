import { constants } from "node:fs";
import {
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { createHash, randomUUID } from "node:crypto";

export const digest = (bytes: Buffer | string): string =>
  createHash("sha256").update(bytes).digest("hex");
const limit = 512 * 1024;

export function relativeName(value: string): string {
  if (
    !value ||
    value.length > 600 ||
    /[\\:|"?*<>\x00-\x1f]/.test(value) ||
    value
      .split("/")
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(part) ||
          [".git", ".pilotdeck"].includes(part.toLowerCase()) ||
          /[. ]$/.test(part),
      )
  )
    throw new Error(
      "Expected a project-relative file path outside reserved directories.",
    );
  return value;
}

export async function safePath(root: string, name: string): Promise<string> {
  const base = await realpath(root);
  if (
    resolve(root).includes(sep + ".pilotdeck" + sep + "sandboxes" + sep) &&
    resolve(root) !== base
  )
    throw new Error("The task workspace was replaced.");
  let cursor = base;
  for (const part of relativeName(name).split("/")) {
    cursor = join(cursor, part);
    const entry = await lstat(cursor).catch(missing);
    if (
      entry?.isSymbolicLink() ||
      (entry && !entry.isFile() && !entry.isDirectory())
    )
      throw new Error("Unsupported workspace entry.");
  }
  return cursor;
}

function missing(e: NodeJS.ErrnoException): undefined {
  if (e.code !== "ENOENT") throw e;
  return undefined;
}

export async function snapshot(
  root: string,
  name: string,
  maxBytes = limit,
): Promise<Buffer | undefined> {
  const path = await safePath(root, name);
  const handle = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ).catch(missing);
  if (!handle) return undefined;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxBytes || stat.nlink > 1)
      throw new Error("Expected a regular file within the material limit.");
    const buffer = Buffer.alloc(stat.size + 1);
    let count = 0;
    while (count < buffer.length) {
      const { bytesRead } = await handle.read(
        buffer,
        count,
        buffer.length - count,
        count,
      );
      if (!bytesRead) break;
      count += bytesRead;
    }
    if (count !== stat.size) throw new Error("File changed while reading.");
    return buffer.subarray(0, count);
  } finally {
    await handle.close();
  }
}

export async function listFiles(
  root: string,
  directory = "",
): Promise<string[]> {
  const target =
    directory && directory !== "." ? await safePath(root, directory) : root;
  return (await readdir(target, { withFileTypes: true }))
    .filter(
      (e) =>
        (e.isFile() || e.isDirectory()) &&
        ![".git", ".pilotdeck", "node_modules"].includes(e.name.toLowerCase()),
    )
    .map((e) => e.name + (e.isDirectory() ? "/" : ""))
    .sort()
    .slice(0, 250);
}

export async function putFile(
  root: string,
  name: string,
  bytes: Buffer | string,
): Promise<void> {
  if (Buffer.byteLength(bytes) > limit)
    throw new Error("File exceeds the worker limit.");
  const path = await safePath(root, name);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await safePath(root, name);
  const temp = join(dirname(path), ".pilotdeck-tmp-" + randomUUID());
  try {
    const old = await lstat(path).catch(missing);
    await writeFile(temp, bytes, {
      flag: "wx",
      mode: old ? old.mode & 0o777 : 0o600,
    });
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(missing);
  }
}

/** Internal directories are created one component at a time; never follow project links. */
export async function sandboxRoot(
  project: string,
  id: string,
): Promise<string> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid sandbox id.");
  let dir = await realpath(project);
  for (const name of [".pilotdeck", "sandboxes", id]) {
    dir = join(dir, name);
    await mkdir(dir, { mode: 0o700 }).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "EEXIST") throw e;
    });
    const stat = await lstat(dir);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new Error("Unsafe sandbox directory.");
    if (name === "sandboxes") {
      await writeFile(join(dir, ".gitignore"), "*\n", {
        flag: "wx",
        mode: 0o600,
      }).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== "EEXIST") throw e;
      });
    }
  }
  return dir;
}

export function textMaterial(bytes: Buffer): string {
  if (bytes.includes(0)) throw new Error("This tool requires a text material.");
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

// Exact files and directory grants share a namespace on case-insensitive hosts.
export function scopesOverlap(a: string, b: string): boolean {
  const left = a.normalize("NFC").toLowerCase(),
    right = b.normalize("NFC").toLowerCase();
  return (
    left === right ||
    left.startsWith(right + "/") ||
    right.startsWith(left + "/")
  );
}

export async function scopeExists(root: string, name: string) {
  return Boolean(await lstat(await safePath(root, name)).catch(missing));
}

export async function collectOutputFiles(
  root: string,
  directories: readonly string[],
) {
  const files: string[] = [];
  let visited = 0;
  const walk = async (name: string) => {
    const path = await safePath(root, name);
    const entry = await lstat(path).catch(missing);
    if (!entry) return;
    if (++visited > 512)
      throw new Error("Output directory exceeds the entry limit.");
    if (entry.isFile()) {
      files.push(name);
      return;
    }
    if (!entry.isDirectory()) throw new Error("Unsupported output entry.");
    for (const child of await readdir(path))
      await walk(relativeName(name + "/" + child));
  };
  for (const directory of directories) await walk(directory);
  return files;
}
