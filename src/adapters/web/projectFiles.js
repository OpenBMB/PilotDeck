/**
 * Workspace-safe project file service.
 *
 * Used by `src/adapters/web/httpRouter.ts` to back the `/api/web/projects/*`
 * file endpoints. Every public method:
 *   - resolves the requested path against `projectRoot`
 *   - rejects paths that escape `projectRoot` (via `..` or absolute leak)
 *   - rejects symlinks that point outside `projectRoot`
 *
 * The service is intentionally narrow — full Phase 4 support (rename, upload,
 * binary metadata) is layered on top of these primitives.
 */
import { logCaughtError } from "../../composition/catchLogging.js";
import { readdir, readFile, realpath, stat, writeFile, mkdir, lstat, } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { dirname, isAbsolute, normalize, relative, resolve } from "node:path";
const DEFAULT_MAX_READ_BYTES = 1024 * 1024; // 1 MiB
const TEXT_EXTENSIONS = new Set([
    "ts",
    "tsx",
    "js",
    "jsx",
    "json",
    "md",
    "mdx",
    "yml",
    "yaml",
    "txt",
    "css",
    "html",
    "py",
    "go",
    "rs",
    "java",
    "c",
    "cpp",
    "h",
    "hpp",
    "sh",
    "bash",
    "toml",
    "ini",
    "csv",
    "tsv",
    "env",
    "lock",
]);
export class WorkspaceBoundaryError extends Error {
    path;
    constructor(path) {
        super(`Path escapes workspace root: ${path}`);
        this.path = path;
        this.name = "WorkspaceBoundaryError";
    }
}
export class ProjectFileService {
    options;
    projectRoot;
    maxReadBytes;
    constructor(options) {
        this.options = options;
        // Resolve symlinks once so subsequent `realpath` checks compare against
        // the same canonical form (e.g. macOS /var → /private/var).
        const resolved = resolve(options.projectRoot);
        let canonical = resolved;
        try {
            canonical = realpathSync(resolved);
        }
        catch (caughtError) {
            logCaughtError("adapters/web/projectFiles.ProjectFileService:106", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
            // Path may not exist yet (writes to a fresh dir); fall back to the
            // lexical resolve.
        }
        this.projectRoot = canonical;
        this.maxReadBytes = options.maxReadBytes ?? DEFAULT_MAX_READ_BYTES;
    }
    async readTree(relativePath = ".") {
        const target = await this.resolveSafe(relativePath);
        const stats = await stat(target);
        if (!stats.isDirectory()) {
            throw new Error(`Not a directory: ${relativePath}`);
        }
        const dir = await readdir(target, { withFileTypes: true });
        const entries = [];
        for (const dirent of dir) {
            const childPath = resolve(target, dirent.name);
            let type = "other";
            if (dirent.isDirectory())
                type = "directory";
            else if (dirent.isFile())
                type = "file";
            else if (dirent.isSymbolicLink())
                type = "symlink";
            let size;
            let modifiedAt;
            try {
                const childStats = await stat(childPath);
                size = childStats.size;
                modifiedAt = childStats.mtime.toISOString();
            }
            catch (caughtError) {
                logCaughtError("adapters/web/projectFiles.ProjectFileService.readTree:134", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
                // ignore
            }
            entries.push({
                name: dirent.name,
                path: this.toRelative(childPath),
                type,
                size,
                modifiedAt,
            });
        }
        entries.sort((a, b) => {
            if (a.type === "directory" && b.type !== "directory")
                return -1;
            if (b.type === "directory" && a.type !== "directory")
                return 1;
            return a.name.localeCompare(b.name);
        });
        return { projectKey: this.projectRoot, entries };
    }
    async readFile(relativePath) {
        const target = await this.resolveSafe(relativePath);
        const stats = await stat(target);
        if (!stats.isFile()) {
            throw new Error(`Not a file: ${relativePath}`);
        }
        const ext = relativePath.split(".").pop()?.toLowerCase() ?? "";
        const isText = TEXT_EXTENSIONS.has(ext);
        if (stats.size > this.maxReadBytes) {
            return {
                projectKey: this.projectRoot,
                path: this.toRelative(target),
                size: stats.size,
                encoding: isText ? "utf8" : "base64",
                binary: !isText,
            };
        }
        if (isText) {
            const content = await readFile(target, "utf8");
            return {
                projectKey: this.projectRoot,
                path: this.toRelative(target),
                size: stats.size,
                encoding: "utf8",
                content,
            };
        }
        const buffer = await readFile(target);
        return {
            projectKey: this.projectRoot,
            path: this.toRelative(target),
            size: stats.size,
            encoding: "base64",
            content: buffer.toString("base64"),
            binary: true,
        };
    }
    async writeFile(relativePath, content, encoding = "utf8") {
        const target = await this.resolveSafeWriting(relativePath);
        await mkdir(dirname(target), { recursive: true });
        if (encoding === "base64") {
            await writeFile(target, Buffer.from(content, "base64"));
        }
        else {
            await writeFile(target, content, "utf8");
        }
    }
    /**
     * Resolve a relative path against the project root and ensure the
     * resolved (and realpath-resolved) target stays within it. Throws
     * `WorkspaceBoundaryError` for escapes.
     */
    async resolveSafe(relativePath) {
        if (isAbsolute(relativePath)) {
            throw new WorkspaceBoundaryError(relativePath);
        }
        const normalized = normalize(relativePath);
        if (normalized.startsWith("..")) {
            throw new WorkspaceBoundaryError(relativePath);
        }
        const target = resolve(this.projectRoot, normalized);
        if (!this.isInsideRoot(target)) {
            throw new WorkspaceBoundaryError(relativePath);
        }
        // Resolve symlinks if the target exists; if it doesn't (e.g. write
        // before create) fall back to the lexical check above.
        try {
            const real = await realpath(target);
            if (!this.isInsideRoot(real)) {
                throw new WorkspaceBoundaryError(relativePath);
            }
            return real;
        }
        catch (error) {
            logCaughtError("adapters/web/projectFiles.ProjectFileService.resolveSafe:229", error, () => error?.code === "ENOENT" || error?.code === "ESRCH" ? "debug" : "warn", {});
            if (error.code === "ENOENT") {
                return target;
            }
            throw error;
        }
    }
    /** Same as resolveSafe but tolerates non-existent paths (for writes). */
    async resolveSafeWriting(relativePath) {
        if (isAbsolute(relativePath)) {
            throw new WorkspaceBoundaryError(relativePath);
        }
        const normalized = normalize(relativePath);
        if (normalized.startsWith("..")) {
            throw new WorkspaceBoundaryError(relativePath);
        }
        const target = resolve(this.projectRoot, normalized);
        if (!this.isInsideRoot(target)) {
            throw new WorkspaceBoundaryError(relativePath);
        }
        let existing = target;
        while (true) {
            try {
                const info = await lstat(existing);
                let canonical;
                try {
                    canonical = await realpath(existing);
                }
                catch (error) {
                    if (info.isSymbolicLink())
                        throw new WorkspaceBoundaryError(relativePath);
                    throw error;
                }
                if (!this.isInsideRoot(canonical))
                    throw new WorkspaceBoundaryError(relativePath);
                if (info.isSymbolicLink() && existing === target)
                    return canonical;
                return resolve(canonical, relative(existing, target));
            }
            catch (error) {
                if (error.code !== "ENOENT")
                    throw error;
                const parent = dirname(existing);
                if (parent === existing)
                    throw new WorkspaceBoundaryError(relativePath);
                existing = parent;
            }
        }
    }
    isInsideRoot(absolutePath) {
        const rel = relative(this.projectRoot, absolutePath);
        return !rel.startsWith("..") && !isAbsolute(rel);
    }
    toRelative(absolutePath) {
        const rel = relative(this.projectRoot, absolutePath);
        return rel === "" ? "." : rel.split(/[\\/]/).join("/");
    }
}
