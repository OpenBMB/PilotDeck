import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

function canCreateSymlinks(): boolean {
  if (process.platform !== "win32") return true;
  const root = mkdtempSync(join(tmpdir(), "pilotdeck-link-probe-"));
  try {
    symlinkSync("target", join(root, "alias"), "file");
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EPERM" || process.env.GITHUB_ACTIONS === "true") throw error;
    return false;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const nativeLinks = canCreateSymlinks();
export const fileLinkOptions = nativeLinks ? {} : {
  skip: "File symlinks require Windows Developer Mode or the symbolic link privilege.",
};

export function directoryLink(target: string, alias: string) {
  // An NTFS junction requires an absolute target. Relative symlinks resolve from the link's parent.
  return nativeLinks
    ? symlink(target, alias, "dir")
    : symlink(resolve(dirname(alias), target), alias, "junction");
}
