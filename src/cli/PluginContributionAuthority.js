import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
function contains(root, candidate) {
    const path = relative(root, candidate);
    return path === "" || (!isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`));
}
function identity(root) {
    const canonical = realpathSync(root);
    const info = statSync(canonical, { bigint: true });
    if (!info.isDirectory())
        throw new Error("Plugin authority scope is not a directory.");
    return { root: canonical, device: String(info.dev), inode: String(info.ino) };
}
/** Persistent same-host claims. A crash never proves original contributions stopped. */
export class PluginContributionAuthority {
    databasePath;
    authority = randomUUID();
    claims = new Map();
    owners = new Set();
    restoration = new AsyncLocalStorage();
    closed = false;
    constructor(databasePath = resolve(homedir(), ".pilotdeck", "plugin-contribution-authority.sqlite")) {
        this.databasePath = databasePath;
    }
    retainOwner(owner) {
        if (this.closed)
            throw new Error("Plugin contribution authority is closed.");
        this.transaction(database => {
            if (database.prepare("SELECT target FROM deletion_fences LIMIT 1").get())
                throw new Error("Plugin owner admission is fenced by deletion.");
        });
        this.owners.add(owner);
        return () => { this.owners.delete(owner); };
    }
    assertOwnerCoverage(owners) {
        this.assertLocalOwnerCoverage(owners);
        this.transaction(database => this.assertExclusiveCoverage(database));
    }
    assertLocalOwnerCoverage(owners) {
        const selected = new Set(owners);
        if (this.closed || selected.size !== this.owners.size || [...this.owners].some(owner => !selected.has(owner))) {
            throw Object.assign(new Error("Original plugin contribution owners are outside deletion coverage."), { code: "result_unknown" });
        }
    }
    /** Called before constructing a runtime or loading a direct SDK contribution. */
    claimDirectory(root, create = false) {
        if (this.closed)
            throw new Error("Plugin contribution authority is closed.");
        if (create)
            mkdirSync(root, { recursive: true });
        const claim = identity(root);
        this.transaction(database => {
            if (database.prepare("SELECT target FROM deletion_fences WHERE authority <> ? LIMIT 1").get(this.authority)) {
                throw new Error("Plugin contribution admission is fenced by deletion.");
            }
            this.assertLegacyCoverage(database);
            if (!database.prepare("SELECT root FROM contribution_protocol WHERE id=1").get()) {
                const marker = randomUUID();
                // Older hosts see an unknown original claim and cannot bypass new members.
                database.prepare("INSERT INTO claims(root,device,inode,authority) VALUES (?,?,?,?)")
                    .run(claim.root, claim.device, claim.inode, marker);
                database.prepare("INSERT INTO contribution_protocol(id,root,authority) VALUES (1,?,?)").run(claim.root, marker);
            }
            const rows = database.prepare("SELECT root, device, inode, authority FROM contribution_claims").all();
            let coveredByAncestor = false;
            for (const row of rows) {
                const overlaps = contains(row.root, claim.root) || contains(claim.root, row.root)
                    || (row.device === claim.device && row.inode === claim.inode);
                if (!overlaps)
                    continue;
                const original = identity(row.root);
                if (original.root !== row.root || original.device !== row.device || original.inode !== row.inode) {
                    throw new Error("Original plugin authority directory identity changed.");
                }
                if (row.authority === this.authority && contains(row.root, claim.root))
                    coveredByAncestor = true;
            }
            if (!coveredByAncestor)
                database.prepare("INSERT OR IGNORE INTO contribution_claims(root, device, inode, authority) VALUES (?, ?, ?, ?)")
                    .run(claim.root, claim.device, claim.inode, this.authority);
        });
        this.claims.set(claim.root, claim);
        return claim.root;
    }
    /** Verify retained filesystem identity as well as the persistent owner token. */
    assertDirectory(root) {
        if (this.closed)
            throw new Error("Plugin contribution authority is closed.");
        const current = identity(root);
        const claim = this.claims.get(current.root);
        if (!claim || claim.device !== current.device || claim.inode !== current.inode) {
            throw new Error("Plugin directory has no original authority claim.");
        }
        this.transaction(database => {
            const rows = database.prepare("SELECT root, authority, device, inode FROM contribution_claims").all();
            const row = rows.find(candidate => contains(candidate.root, claim.root) && candidate.authority === this.authority);
            if (!row) {
                throw new Error("Plugin authority claim changed or is unavailable.");
            }
            const original = identity(row.root);
            if (original.device !== row.device || original.inode !== row.inode)
                throw new Error("Original authority scope identity changed.");
        });
        return claim.root;
    }
    /** Validate the exact retained host owner before a PluginRuntime publishes. */
    assertRuntimeAdmission(input) {
        if (!this.owners.has(input.owner)) {
            throw Object.assign(new Error("Plugin runtime owner is not retained by the original host."), { code: "result_unknown" });
        }
        this.assertLocalOwnerCoverage([input.owner]);
        if (!input.projectRoot || !input.pilotHome) {
            throw Object.assign(new Error("Plugin runtime owner paths are incomplete."), { code: "result_unknown" });
        }
        for (const directory of input.directories)
            this.assertDirectory(directory);
        this.transaction(database => {
            const fences = database.prepare("SELECT target, operation, authority FROM deletion_fences").all();
            const restoration = this.restoration.getStore();
            if (fences.some(fence => input.directories.some(directory => contains(directory, fence.target) || contains(fence.target, directory))
                && !(fence.authority === this.authority && restoration?.active && restoration.phase === "cancelled-reconstruction"
                    && restoration.owner === input.owner && restoration.runtime === input.runtime
                    && restoration.target === fence.target && restoration.operationId === fence.operation))) {
                throw new Error("Plugin runtime publication is fenced by durable deletion.");
            }
        });
    }
    /** The original registry enters only after its deletion participant reconciles cancellation. */
    async reconstructCancelled(input, reconstruct) {
        if (this.closed || !this.owners.has(input.owner) || realpathSync(input.target) !== input.target) {
            throw Object.assign(new Error("Cancelled reconstruction owner or target is unavailable."), { code: "result_unknown" });
        }
        this.transaction(database => {
            const fence = database.prepare("SELECT operation,authority FROM deletion_fences WHERE target=?").get(input.target);
            if (fence?.operation !== input.operationId || fence.authority !== this.authority) {
                throw new Error("Cancelled reconstruction does not match the original durable operation.");
            }
        });
        const context = { ...input, phase: "cancelled-reconstruction", active: true };
        try {
            return await this.restoration.run(context, reconstruct);
        }
        finally {
            context.active = false;
        }
    }
    /** The registry calls this only after original runtime and SDK cleanup is confirmed. */
    releaseAfterDrain() {
        if (this.closed)
            return;
        if (this.owners.size)
            throw Object.assign(new Error("Original plugin contribution owners have not drained."), { code: "result_unknown" });
        if (this.claims.size)
            this.transaction(database => {
                if (database.prepare("SELECT target FROM deletion_fences WHERE authority=? LIMIT 1").get(this.authority)) {
                    throw new Error("Unreconciled plugin deletion retains the original authority.");
                }
                database.prepare("DELETE FROM claims WHERE authority = ?").run(this.authority);
                database.prepare("DELETE FROM contribution_claims WHERE authority = ?").run(this.authority);
                if (!database.prepare("SELECT root FROM contribution_claims LIMIT 1").get()) {
                    database.exec("DELETE FROM claims WHERE EXISTS (SELECT 1 FROM contribution_protocol WHERE contribution_protocol.root=claims.root AND contribution_protocol.authority=claims.authority)");
                    database.exec("DELETE FROM contribution_protocol");
                }
            });
        this.closed = true;
        this.claims.clear();
    }
    sealDeletion(target, operationId) {
        this.transaction(database => {
            // Registration and exclusive deletion use the same transaction boundary.
            this.assertExclusiveCoverage(database);
            database.prepare("INSERT INTO deletion_fences(target,operation,authority) VALUES (?,?,?)")
                .run(target, operationId, this.authority);
        });
    }
    assertLegacyCoverage(database) {
        if (database.prepare("SELECT root FROM claims WHERE authority <> ? AND NOT EXISTS (SELECT 1 FROM contribution_protocol WHERE contribution_protocol.root=claims.root AND contribution_protocol.authority=claims.authority) LIMIT 1").get(this.authority)) {
            throw new Error("Another or unconfirmed legacy host plugin contribution authority is registered.");
        }
    }
    assertExclusiveCoverage(database) {
        this.assertLegacyCoverage(database);
        if (database.prepare("SELECT root FROM contribution_claims WHERE authority <> ? LIMIT 1").get(this.authority)) {
            throw new Error("Other or unconfirmed plugin contribution owners are outside deletion coverage.");
        }
    }
    finishDeletion(target, operationId) {
        this.transaction(database => {
            const row = database.prepare("SELECT operation,authority FROM deletion_fences WHERE target=?").get(target);
            if (row?.operation !== operationId || row.authority !== this.authority)
                throw new Error("Original durable deletion fence differs.");
            database.prepare("DELETE FROM deletion_fences WHERE target=?").run(target);
        });
    }
    transaction(operation) {
        mkdirSync(dirname(this.databasePath), { recursive: true, mode: 0o700 });
        const database = new DatabaseSync(this.databasePath);
        let acquired = false;
        try {
            database.exec("PRAGMA busy_timeout = 5000");
            database.exec("CREATE TABLE IF NOT EXISTS claims(root TEXT PRIMARY KEY, device TEXT NOT NULL, inode TEXT NOT NULL, authority TEXT NOT NULL)");
            database.exec("CREATE TABLE IF NOT EXISTS contribution_claims(root TEXT NOT NULL, device TEXT NOT NULL, inode TEXT NOT NULL, authority TEXT NOT NULL, PRIMARY KEY(root,authority))");
            database.exec("CREATE TABLE IF NOT EXISTS contribution_protocol(id INTEGER PRIMARY KEY CHECK(id=1), root TEXT NOT NULL, authority TEXT NOT NULL)");
            database.exec("CREATE TABLE IF NOT EXISTS deletion_fences(target TEXT PRIMARY KEY, operation TEXT NOT NULL, authority TEXT NOT NULL)");
            database.exec("BEGIN IMMEDIATE");
            acquired = true;
            const result = operation(database);
            database.exec("COMMIT");
            acquired = false;
            return result;
        }
        catch (cause) {
            throw Object.assign(new Error("Plugin contribution ownership is unconfirmed; loading was refused.", { cause }), { code: "result_unknown" });
        }
        finally {
            try {
                if (acquired)
                    database.exec("ROLLBACK");
            }
            finally {
                database.close();
            }
        }
    }
}
