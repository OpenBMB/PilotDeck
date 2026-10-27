import { logCaughtError } from "../../composition/catchLogging.js";
import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, posix, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { getPilotExtensionPaths } from "../../pilot/paths.js";
import { isVirtualProjectRoot } from "../../pilot/writablePaths.js";
/**
 * Slug rules — keep tight so the directory name is safe on every
 * filesystem we ship to (mac/linux/windows) and never composes into a
 * path-traversal payload.
 */
const SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
/** Caps mirror the legacy `ui/server/routes/skills.js` limits. */
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILE_COUNT = 500;
const RISKY_EXTS = new Set([
    ".sh",
    ".bash",
    ".zsh",
    ".fish",
    ".exe",
    ".bat",
    ".cmd",
    ".dll",
    ".so",
    ".dylib",
]);
/**
 * Authoritative skill-CRUD layer used by every host (gateway clients,
 * UI server, future SDK callers). Reads the release's bundled skill root and
 * owns the editable layouts under `~/.pilotdeck/skills/` (user scope) and
 * `<projectRoot>/.pilotdeck/skills/` (project scope). Legacy third-party skill
 * directories are intentionally not consulted — conflating them with
 * PilotDeck's layout caused the UI/agent skill drift the migration fixes.
 */
export class SkillManager {
    pilotHome;
    builtinSkillsRootPath;
    generalCwdPaths;
    env;
    constructor(options) {
        this.pilotHome = resolve(options.pilotHome);
        this.env = options.env;
        this.builtinSkillsRootPath = options.builtinSkillsRoot
            ? resolve(options.builtinSkillsRoot)
            : null;
        const defaults = [this.pilotHome];
        this.generalCwdPaths = (options.generalCwdPaths ?? defaults).map((p) => resolve(p));
    }
    // -------------------------------------------------------------------
    // Path resolution
    // -------------------------------------------------------------------
    userSkillsRoot() {
        return getPilotExtensionPaths(this.pilotHome, this.pilotHome).globalSkillsDir;
    }
    builtinSkillsRoot() {
        if (!this.builtinSkillsRootPath) {
            throw new SkillManagerError("not_configured", "Built-in skills root is not configured.");
        }
        return this.builtinSkillsRootPath;
    }
    projectSkillsRoot(projectRoot) {
        return getPilotExtensionPaths(projectRoot, this.pilotHome).projectSkillsDir;
    }
    isGeneralCwd(projectKey) {
        if (!projectKey)
            return false;
        return this.generalCwdPaths.includes(resolve(projectKey))
            || isVirtualProjectRoot({
                projectRoot: projectKey,
                pilotHome: this.pilotHome,
                env: this.env,
            });
    }
    /** Resolve a `(scope, slug, projectKey)` triple to a target dir. */
    resolveScopeRoot(scope, projectKey) {
        if (scope === "builtin") {
            return this.builtinSkillsRoot();
        }
        if (scope === "project") {
            if (!projectKey || this.isGeneralCwd(projectKey)) {
                throw new SkillManagerError("project_required", "Project scope requires a real project (general chat doesn't qualify).");
            }
            return this.projectSkillsRoot(projectKey);
        }
        return this.userSkillsRoot();
    }
    assertMutableScope(scope) {
        if (scope === "builtin") {
            throw new SkillManagerError("read_only", "Built-in skills are read-only. Create a user or project override to edit this skill.");
        }
    }
    resolveSkillDir(input) {
        if (!isValidSlug(input.slug)) {
            throw new SkillManagerError("invalid_slug", `Invalid slug "${input.slug}". Allowed: [a-zA-Z0-9][a-zA-Z0-9._-]{0,99}, no "..".`);
        }
        const root = this.resolveScopeRoot(input.scope, input.projectKey);
        return join(root, input.slug);
    }
    // -------------------------------------------------------------------
    // Public API
    // -------------------------------------------------------------------
    async list(input) {
        const projectKey = input.projectKey ?? null;
        const effectiveProject = this.isGeneralCwd(projectKey) ? null : projectKey;
        const builtinSkills = this.builtinSkillsRootPath
            ? await listSkillsIn(this.builtinSkillsRootPath, "builtin")
            : [];
        const userSkills = await listSkillsIn(this.userSkillsRoot(), "user");
        const projectSkills = effectiveProject
            ? await listSkillsIn(this.projectSkillsRoot(effectiveProject), "project")
            : [];
        const builtinSlugs = new Set(builtinSkills.map((skill) => skill.slug));
        const userSlugs = new Set(userSkills.map((skill) => skill.slug));
        const projectSlugs = new Set(projectSkills.map((skill) => skill.slug));
        const builtin = builtinSkills.map((skill) => ({
            ...skill,
            ...(projectSlugs.has(skill.slug)
                ? { overriddenBy: "project" }
                : userSlugs.has(skill.slug)
                    ? { overriddenBy: "user" }
                    : {}),
        }));
        const user = userSkills.map((skill) => ({
            ...skill,
            ...(builtinSlugs.has(skill.slug) ? { overridesBuiltin: true } : {}),
            ...(projectSlugs.has(skill.slug) ? { overriddenBy: "project" } : {}),
        }));
        const project = projectSkills.map((skill) => ({
            ...skill,
            ...(builtinSlugs.has(skill.slug) ? { overridesBuiltin: true } : {}),
        }));
        const scope = input.scope ?? "all";
        if (!["builtin", "user", "project", "plugin", "all"].includes(scope)) {
            throw new SkillManagerError("invalid_input", `Invalid skill scope: ${String(scope)}.`);
        }
        const query = (input.query ?? "").trim().toLocaleLowerCase();
        if (query.length > 256)
            throw new SkillManagerError("invalid_input", "query must not exceed 256 characters.");
        const limit = input.limit ?? 10;
        if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
            throw new SkillManagerError("invalid_input", "limit must be an integer between 1 and 50.");
        }
        const signature = Buffer.from(JSON.stringify({ projectKey: effectiveProject, query, scope })).toString("base64url");
        const offset = decodeListCursor(input.cursor, signature);
        const selected = scope === "builtin" ? builtin
            : scope === "user" ? user
                : scope === "project" ? project
                    : scope === "plugin" ? []
                        : [...builtin, ...user, ...project];
        const searchable = selected
            .map((skill) => ({ ...skill, command: `/${skill.slug}`, matches: skillMatches(skill, query) }))
            .filter((skill) => !query || skill.matches.length > 0)
            .sort((left, right) => left.command.localeCompare(right.command));
        const items = searchable.slice(offset, offset + limit).map((item) => ({
            ...item,
            ...(item.matches.length > 0 ? { matches: item.matches } : {}),
        }));
        const nextOffset = offset + items.length;
        return {
            builtin,
            user,
            project,
            projectPath: effectiveProject,
            items,
            ...(nextOffset < searchable.length
                ? { nextCursor: Buffer.from(JSON.stringify({ offset: nextOffset, signature })).toString("base64url") }
                : {}),
        };
    }
    async read(input) {
        const skillDir = this.resolveSkillDir(input);
        const skillFile = join(skillDir, "SKILL.md");
        let content;
        try {
            content = await fs.readFile(skillFile, "utf8");
        }
        catch (e) {
            logCaughtError("extension/skills/SkillManager.SkillManager.read:242", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {});
            if (e.code === "ENOENT") {
                throw new SkillManagerError("not_found", `SKILL.md not found at ${skillFile}.`);
            }
            throw e;
        }
        const skill = await readSkillMeta(skillDir, input.scope);
        return { content, scope: input.scope, slug: input.slug, skill };
    }
    async write(input) {
        this.assertMutableScope(input.scope);
        if (typeof input.content !== "string") {
            throw new SkillManagerError("invalid_input", "content (string) is required.");
        }
        const skillDir = this.resolveSkillDir(input);
        await fs.mkdir(skillDir, { recursive: true });
        const skillFile = join(skillDir, "SKILL.md");
        await fs.writeFile(skillFile, input.content, "utf8");
        const skill = await readSkillMeta(skillDir, input.scope);
        return { ok: true, scope: input.scope, slug: input.slug, skill };
    }
    async create(input) {
        this.assertMutableScope(input.scope);
        const skillDir = this.resolveSkillDir(input);
        await fs.mkdir(resolve(skillDir, ".."), { recursive: true });
        try {
            await fs.mkdir(skillDir);
        }
        catch (e) {
            logCaughtError("extension/skills/SkillManager.SkillManager.create:272", e, () => e?.code === "EEXIST" ? "debug" : "warn", {});
            if (e.code === "EEXIST") {
                throw new SkillManagerError("conflict", `Skill already exists at ${skillDir}.`);
            }
            throw e;
        }
        const finalContent = typeof input.content === "string" && input.content.trim()
            ? input.content
            : buildInitialSkillContent({
                slug: input.slug,
                name: input.name,
                description: input.description,
                body: input.body,
            });
        const skillFile = join(skillDir, "SKILL.md");
        await fs.writeFile(skillFile, finalContent, "utf8");
        const skill = await readSkillMeta(skillDir, input.scope);
        return {
            ok: true,
            scope: input.scope,
            slug: input.slug,
            skillPath: skillDir,
            skill,
        };
    }
    async delete(input) {
        this.assertMutableScope(input.scope);
        const skillDir = this.resolveSkillDir(input);
        try {
            await fs.rm(skillDir, { recursive: true, force: true });
        }
        catch (e) {
            logCaughtError("extension/skills/SkillManager.SkillManager.delete:307", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "warn", {});
            if (e.code !== "ENOENT")
                throw e;
        }
        return { ok: true, scope: input.scope, slug: input.slug };
    }
    async validate(input) {
        if ("sourcePath" in input && typeof input.sourcePath === "string" && input.sourcePath.trim()) {
            const resolved = resolve(expandHome(input.sourcePath.trim()));
            const result = await validateFromDisk(resolved);
            return { ...result, sourcePath: resolved };
        }
        if ("files" in input && Array.isArray(input.files)) {
            return validateFromManifest(input.skillMdContent ?? "", input.files);
        }
        throw new SkillManagerError("invalid_input", "Provide either { sourcePath } or { skillMdContent, files: [...] }.");
    }
    async import(input) {
        this.assertMutableScope(input.scope);
        if (typeof input.sourcePath !== "string" || !input.sourcePath.trim()) {
            throw new SkillManagerError("invalid_input", "sourcePath is required.");
        }
        const importMode = input.mode === "symlink" ? "symlink" : "copy";
        const resolvedSource = resolve(expandHome(input.sourcePath.trim()));
        let stat;
        try {
            stat = await fs.stat(resolvedSource);
        }
        catch (e) {
            logCaughtError("extension/skills/SkillManager.SkillManager.import:339", e, "warn", {});
            if (e.code === "ENOENT") {
                throw new SkillManagerError("source_missing", `Source path does not exist: ${resolvedSource}`);
            }
            throw e;
        }
        if (!stat.isDirectory()) {
            throw new SkillManagerError("source_not_directory", `Source path is not a directory: ${resolvedSource}`);
        }
        try {
            await fs.access(join(resolvedSource, "SKILL.md"));
        }
        catch (caughtError) {
            logCaughtError("extension/skills/SkillManager.SkillManager.import:356", caughtError, "warn", {});
            throw new SkillManagerError("no_skill_md", `Source folder does not contain a SKILL.md at the root: ${resolvedSource}`);
        }
        const inferredSlug = (input.slug && input.slug.trim()) || basename(resolvedSource);
        if (!isValidSlug(inferredSlug)) {
            throw new SkillManagerError("invalid_slug", `Invalid slug "${inferredSlug}". Allowed: [a-zA-Z0-9][a-zA-Z0-9._-]{0,99}, no "..".`);
        }
        const root = this.resolveScopeRoot(input.scope, input.projectKey);
        const targetDir = join(root, inferredSlug);
        if (resolve(targetDir) === resolvedSource) {
            throw new SkillManagerError("self_import", "Source and target resolve to the same path; pick a different slug or scope.");
        }
        let exists = false;
        try {
            await fs.access(targetDir);
            exists = true;
        }
        catch (caughtError) {
            logCaughtError("extension/skills/SkillManager.SkillManager.import:385", caughtError, "debug", {});
            /* not present, good */
        }
        if (exists && !input.force) {
            throw new SkillManagerError("conflict", `Skill already exists at ${targetDir}. Re-run with force=true to overwrite.`);
        }
        const validation = await validateFromDisk(resolvedSource);
        if (!validation.ok) {
            throw new SkillValidationError(validation);
        }
        if (exists) {
            await fs.rm(targetDir, { recursive: true, force: true });
        }
        await fs.mkdir(root, { recursive: true });
        if (importMode === "symlink") {
            await fs.symlink(resolvedSource, targetDir, "dir");
        }
        else {
            await fs.cp(resolvedSource, targetDir, {
                recursive: true,
                force: true,
                dereference: false,
                errorOnExist: false,
            });
        }
        const skill = await readSkillMeta(targetDir, input.scope);
        return {
            ok: true,
            mode: importMode,
            scope: input.scope,
            slug: inferredSlug,
            sourcePath: resolvedSource,
            skillPath: targetDir,
            skill,
            validation,
        };
    }
    async scan(input) {
        if (typeof input.parentPath !== "string" || !input.parentPath.trim()) {
            throw new SkillManagerError("invalid_input", "parentPath is required.");
        }
        const resolvedRoot = resolve(expandHome(input.parentPath.trim()));
        let entries;
        try {
            const rootStat = await fs.stat(resolvedRoot);
            if (!rootStat.isDirectory()) {
                throw new SkillManagerError("not_directory", `Path is not a directory: ${resolvedRoot}`);
            }
            entries = await fs.readdir(resolvedRoot, { withFileTypes: true });
        }
        catch (e) {
            logCaughtError("extension/skills/SkillManager.SkillManager.scan:441", e, "warn", {});
            if (e instanceof SkillManagerError)
                throw e;
            if (e.code === "ENOENT") {
                throw new SkillManagerError("not_found", `Directory not found: ${resolvedRoot}`);
            }
            throw e;
        }
        const currentFolder = await buildSkillScanFolder(resolvedRoot, basename(resolvedRoot));
        const childFolders = [];
        for (const entry of entries) {
            if (!entry.isDirectory() && !entry.isSymbolicLink())
                continue;
            let isDir = entry.isDirectory();
            if (!isDir) {
                try {
                    const target = await fs.stat(join(resolvedRoot, entry.name));
                    isDir = target.isDirectory();
                }
                catch (caughtError) {
                    logCaughtError("extension/skills/SkillManager.SkillManager.scan:458", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
                    isDir = false;
                }
            }
            if (!isDir)
                continue;
            const subDir = join(resolvedRoot, entry.name);
            childFolders.push(await buildSkillScanFolder(subDir, entry.name));
        }
        childFolders.sort((a, b) => {
            if (a.hasSkillMd !== b.hasSkillMd)
                return a.hasSkillMd ? -1 : 1;
            return a.folderName.localeCompare(b.folderName);
        });
        const folders = currentFolder.hasSkillMd
            ? [currentFolder, ...childFolders]
            : childFolders;
        return { parentPath: resolvedRoot, folders };
    }
}
// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
/**
 * Domain error carrying a stable machine-readable `code`. Hosts convert
 * this into 4xx HTTP responses or gateway error frames.
 */
export class SkillManagerError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "SkillManagerError";
    }
}
/**
 * Specialised error wrapping a validation result that failed the
 * hard-fail checks. Hosts can surface the structured `validation` payload
 * back to the UI so the user sees which specific rules were violated.
 */
export class SkillValidationError extends SkillManagerError {
    validation;
    constructor(validation) {
        super("validation_failed", "Validation failed.");
        this.validation = validation;
        this.name = "SkillValidationError";
    }
}
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function isValidSlug(slug) {
    return typeof slug === "string" && SLUG_RE.test(slug) && !slug.includes("..");
}
function expandHome(p) {
    if (p === "~")
        return homedir();
    if (p.startsWith("~/"))
        return join(homedir(), p.slice(2));
    return p;
}
/**
 * Build a fresh SKILL.md from user-supplied fields. We emit a minimal
 * YAML frontmatter block (just `name` and `description`) plus a markdown
 * body, matching what `ui/server/routes/skills.js` used to write so
 * exporters/diffs don't churn.
 */
function buildInitialSkillContent(input) {
    const fmName = (input.name ?? input.slug).replace(/\n/g, " ").trim();
    const fmDesc = (input.description ?? "").replace(/\n/g, " ").trim();
    const lines = ["---", `name: ${fmName}`];
    if (fmDesc)
        lines.push(`description: ${fmDesc}`);
    lines.push("---", "", `# ${fmName}`, "");
    if (input.body && input.body.trim()) {
        lines.push(input.body.trim(), "");
    }
    else {
        lines.push("Describe what this skill does, when to invoke it, and any prerequisites.", "");
    }
    return lines.join("\n");
}
function parseSkillFrontmatter(content) {
    return parseSkillFrontmatterWithMeta(content).frontmatter;
}
function parseSkillFrontmatterWithMeta(content) {
    if (!content.startsWith("---")) {
        return { frontmatter: {}, usedCompatibilityFallback: false };
    }
    // Accept both `\n---\n` and `\n---` (no trailing newline) closing
    // fences; some editors strip the trailing newline on save.
    const endRel = content.slice(3).search(/\r?\n---/);
    if (endRel === -1) {
        return { frontmatter: {}, usedCompatibilityFallback: false };
    }
    const fmRaw = content.slice(3, 3 + endRel).replace(/^\r?\n/, "");
    try {
        const parsed = parseYaml(fmRaw);
        return {
            frontmatter: parsed && typeof parsed === "object" && !Array.isArray(parsed)
                ? parsed
                : {},
            usedCompatibilityFallback: false,
        };
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.parseSkillFrontmatterWithMeta:586", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        const compat = parseCompatFrontmatter(fmRaw);
        return {
            frontmatter: compat,
            usedCompatibilityFallback: Object.keys(compat).length > 0,
        };
    }
}
function parseCompatFrontmatter(fmRaw) {
    const result = {};
    const lines = fmRaw.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const scalarMatch = line.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.+?)\s*$/);
        if (!scalarMatch)
            continue;
        const key = scalarMatch[1];
        const rawValue = scalarMatch[2];
        const blockMatch = rawValue.match(/^([>|])\s*$/);
        if (blockMatch) {
            const blockLines = [];
            i += 1;
            while (i < lines.length) {
                const next = lines[i];
                if (/^[A-Za-z][A-Za-z0-9_-]*\s*:/.test(next)) {
                    i -= 1;
                    break;
                }
                blockLines.push(next.replace(/^ {1,2}/, ""));
                i += 1;
            }
            result[key] = blockLines.join("\n").trim();
            continue;
        }
        result[key] = rawValue.trim().replace(/^["']|["']$/g, "");
    }
    return result;
}
async function readSkillMeta(skillDir, scope) {
    const skillFile = join(skillDir, "SKILL.md");
    let content;
    try {
        content = await fs.readFile(skillFile, "utf8");
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.readSkillMeta:634", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        return null;
    }
    const fm = parseSkillFrontmatter(content);
    let mtime = null;
    try {
        const stat = await fs.stat(skillFile);
        mtime = stat.mtimeMs;
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.readSkillMeta:642", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
        /* ignore */
    }
    return {
        slug: basename(skillDir),
        name: typeof fm.name === "string" ? fm.name : basename(skillDir),
        description: typeof fm.description === "string" ? fm.description : "",
        version: typeof fm.version === "string"
            ? fm.version
            : typeof fm.version === "number"
                ? String(fm.version)
                : null,
        skillFile,
        skillDir,
        scope,
        readonly: scope === "builtin",
        mtime,
    };
}
async function buildSkillScanFolder(skillDir, folderName) {
    let hasSkillMd = false;
    let meta = null;
    try {
        await fs.access(join(skillDir, "SKILL.md"));
        hasSkillMd = true;
        meta = await readSkillMeta(skillDir, "user");
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.buildSkillScanFolder:670", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
        /* no SKILL.md */
    }
    let fileCount = 0;
    let totalSize = 0;
    if (hasSkillMd) {
        try {
            const files = await fs.readdir(skillDir, { recursive: true, withFileTypes: false });
            for (const file of files) {
                try {
                    const stats = await fs.stat(join(skillDir, String(file)));
                    if (stats.isFile()) {
                        fileCount++;
                        totalSize += stats.size;
                    }
                }
                catch (caughtError) {
                    logCaughtError("extension/skills/SkillManager.buildSkillScanFolder:686", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
                    /* skip */
                }
            }
        }
        catch (caughtError) {
            logCaughtError("extension/skills/SkillManager.buildSkillScanFolder:690", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
            /* skip */
        }
    }
    return {
        folderName,
        hasSkillMd,
        name: meta?.name ?? null,
        description: meta?.description ?? null,
        sourcePath: skillDir,
        fileCount,
        totalSize,
    };
}
async function listSkillsIn(root, scope) {
    let entries;
    try {
        entries = await fs.readdir(root, { withFileTypes: true });
    }
    catch (e) {
        logCaughtError("extension/skills/SkillManager.listSkillsIn:710", e, () => e?.code === "ENOENT" || e?.code === "ESRCH" ? "debug" : "warn", {});
        if (e.code === "ENOENT")
            return [];
        throw e;
    }
    const skills = [];
    for (const entry of entries) {
        if (!isValidSlug(entry.name))
            continue;
        let isSkillDir = entry.isDirectory();
        if (!isSkillDir && entry.isSymbolicLink()) {
            // Accept symlinks-to-directories (the import-as-symlink path
            // creates these). Resolve and verify the target is a real dir.
            try {
                const target = await fs.stat(join(root, entry.name));
                isSkillDir = target.isDirectory();
            }
            catch (caughtError) {
                logCaughtError("extension/skills/SkillManager.listSkillsIn:724", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
                isSkillDir = false;
            }
        }
        if (!isSkillDir)
            continue;
        const meta = await readSkillMeta(join(root, entry.name), scope);
        if (!meta)
            continue;
        skills.push(meta);
    }
    skills.sort((a, b) => a.slug.localeCompare(b.slug));
    return skills;
}
// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------
function pushIssue(arr, code, message) {
    arr.push({ code, message });
}
function validateRequiredFrontmatter(skillMdContent, hardFails, warnings) {
    if (typeof skillMdContent !== "string" || !skillMdContent.trim()) {
        pushIssue(hardFails, "no_skill_md", "SKILL.md is empty or missing.");
        return null;
    }
    const parsed = parseSkillFrontmatterWithMeta(skillMdContent);
    const fm = parsed.frontmatter;
    if (Object.keys(fm).length === 0 && !skillMdContent.startsWith("---")) {
        pushIssue(hardFails, "frontmatter_missing", "SKILL.md does not start with a YAML frontmatter block.");
        return fm;
    }
    if (parsed.usedCompatibilityFallback) {
        pushIssue(warnings, "frontmatter_compat_fallback", "Frontmatter was parsed with compatibility fallback; consider standard YAML formatting.");
    }
    if (typeof fm.name !== "string" || !fm.name.trim()) {
        pushIssue(hardFails, "frontmatter_missing_name", "Frontmatter is missing required field: name.");
    }
    if (typeof fm.description !== "string" || !fm.description.trim()) {
        pushIssue(hardFails, "frontmatter_missing_description", "Frontmatter is missing required field: description (skill won't surface in the slash menu without it).");
    }
    else {
        const desc = fm.description.trim();
        if (desc.length < 20) {
            pushIssue(warnings, "description_short", `Description is short (${desc.length} chars). Consider expanding for better discovery.`);
        }
        if (desc.length > 1024) {
            pushIssue(warnings, "description_long", `Description is very long (${desc.length} chars). Most slash-menu surfaces truncate this.`);
        }
    }
    return fm;
}
async function validateFromDisk(sourcePath) {
    const hardFails = [];
    const warnings = [];
    const stats = { fileCount: 0, totalBytes: 0 };
    let frontmatter = null;
    let stat;
    try {
        stat = await fs.stat(sourcePath);
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.validateFromDisk:805", caughtError, "warn", {});
        pushIssue(hardFails, "source_missing", `Source path does not exist: ${sourcePath}`);
        return { ok: false, hardFails, warnings, stats, frontmatter };
    }
    if (!stat.isDirectory()) {
        pushIssue(hardFails, "source_not_directory", `Source path is not a directory: ${sourcePath}`);
        return { ok: false, hardFails, warnings, stats, frontmatter };
    }
    let skillMdContent = "";
    try {
        skillMdContent = await fs.readFile(join(sourcePath, "SKILL.md"), "utf8");
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.validateFromDisk:817", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        pushIssue(hardFails, "no_skill_md", "Source folder does not contain a SKILL.md at the root.");
        return { ok: false, hardFails, warnings, stats, frontmatter };
    }
    frontmatter = validateRequiredFrontmatter(skillMdContent, hardFails, warnings);
    await walkDir(sourcePath, "", stats, hardFails, warnings);
    if (stats.fileCount > MAX_FILE_COUNT) {
        pushIssue(hardFails, "too_many_files", `Bundle has more than ${MAX_FILE_COUNT} files.`);
    }
    if (stats.totalBytes > MAX_TOTAL_BYTES) {
        pushIssue(hardFails, "total_too_large", `Bundle total size exceeds ${MAX_TOTAL_BYTES} bytes (${stats.totalBytes}).`);
    }
    return { ok: hardFails.length === 0, hardFails, warnings, stats, frontmatter };
}
async function walkDir(dir, relPrefix, stats, hardFails, warnings) {
    let entries;
    try {
        entries = await fs.readdir(dir, { withFileTypes: true });
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.walkDir:849", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
        return;
    }
    for (const entry of entries) {
        if (stats.fileCount > MAX_FILE_COUNT)
            return;
        const rel = posix.join(relPrefix, entry.name);
        const abs = join(dir, entry.name);
        if (entry.isSymbolicLink()) {
            pushIssue(warnings, "contains_symlink", `Bundle contains a symlink: ${rel}`);
            continue;
        }
        if (entry.isDirectory()) {
            await walkDir(abs, rel, stats, hardFails, warnings);
            continue;
        }
        stats.fileCount += 1;
        try {
            const fileStat = await fs.stat(abs);
            stats.totalBytes += fileStat.size;
            if (fileStat.size > MAX_FILE_BYTES) {
                pushIssue(hardFails, "file_too_large", `File exceeds ${MAX_FILE_BYTES} bytes: ${rel} (${fileStat.size} bytes)`);
            }
            else if (fileStat.size > 1024 * 1024) {
                pushIssue(warnings, "file_large", `Large file: ${rel} (${(fileStat.size / 1024 / 1024).toFixed(1)} MB)`);
            }
        }
        catch (caughtError) {
            logCaughtError("extension/skills/SkillManager.walkDir:881", caughtError, () => caughtError?.code === "ENOENT" || caughtError?.code === "ESRCH" ? "debug" : "warn", {});
            /* unreadable, skip */
        }
        const ext = extOf(entry.name).toLowerCase();
        if (RISKY_EXTS.has(ext)) {
            pushIssue(warnings, "risky_extension", `Executable-style file (${ext}): ${rel}`);
        }
    }
}
function extOf(name) {
    const idx = name.lastIndexOf(".");
    if (idx <= 0)
        return "";
    return name.slice(idx);
}
function skillMatches(skill, query) {
    if (!query)
        return [];
    const matches = [];
    appendSkillMatches(matches, "name", skill.name, query);
    appendSkillMatches(matches, "description", skill.description, query);
    return matches;
}
function appendSkillMatches(output, field, value, query) {
    const searchable = value.toLocaleLowerCase();
    let offset = 0;
    while (offset <= searchable.length - query.length) {
        const start = searchable.indexOf(query, offset);
        if (start < 0)
            break;
        output.push({ field, start, end: start + query.length });
        offset = start + Math.max(query.length, 1);
    }
}
function decodeListCursor(value, signature) {
    if (!value)
        return 0;
    try {
        const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
        if (!Number.isInteger(parsed.offset) || parsed.offset < 0 || parsed.signature !== signature) {
            throw new Error("invalid cursor");
        }
        return parsed.offset;
    }
    catch (caughtError) {
        logCaughtError("extension/skills/SkillManager.decodeListCursor:935", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        throw new SkillManagerError("invalid_input", "cursor is invalid or does not match the query.");
    }
}
function validateFromManifest(skillMdContent, files) {
    const hardFails = [];
    const warnings = [];
    const stats = { fileCount: 0, totalBytes: 0 };
    let hasSkillMd = false;
    for (const f of files) {
        const rel = typeof f.relativePath === "string" ? f.relativePath : null;
        if (!rel)
            continue;
        if (rel === "SKILL.md")
            hasSkillMd = true;
        if (rel.includes("..") || isAbsolute(rel)) {
            pushIssue(hardFails, "unsafe_path", `File path is unsafe: ${rel}`);
            continue;
        }
        const size = Number(f.size) || 0;
        stats.fileCount += 1;
        stats.totalBytes += size;
        if (size > MAX_FILE_BYTES) {
            pushIssue(hardFails, "file_too_large", `File exceeds ${MAX_FILE_BYTES} bytes: ${rel} (${size} bytes)`);
        }
        else if (size > 1024 * 1024) {
            pushIssue(warnings, "file_large", `Large file: ${rel} (${(size / 1024 / 1024).toFixed(1)} MB)`);
        }
        const ext = extOf(rel).toLowerCase();
        if (RISKY_EXTS.has(ext)) {
            pushIssue(warnings, "risky_extension", `Executable-style file (${ext}): ${rel}`);
        }
    }
    if (!hasSkillMd) {
        pushIssue(hardFails, "no_skill_md", "No SKILL.md at the root of the picked folder.");
    }
    if (stats.fileCount > MAX_FILE_COUNT) {
        pushIssue(hardFails, "too_many_files", `Bundle has more than ${MAX_FILE_COUNT} files.`);
    }
    if (stats.totalBytes > MAX_TOTAL_BYTES) {
        pushIssue(hardFails, "total_too_large", `Bundle total size exceeds ${MAX_TOTAL_BYTES} bytes (${stats.totalBytes}).`);
    }
    let frontmatter = null;
    if (hasSkillMd) {
        frontmatter = validateRequiredFrontmatter(skillMdContent, hardFails, warnings);
    }
    return { ok: hardFails.length === 0, hardFails, warnings, stats, frontmatter };
}
