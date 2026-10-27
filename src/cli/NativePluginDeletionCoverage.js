import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { acknowledgePluginDeletionRelease, readPluginDeletionParticipant, resolvePluginDeletionParticipantDatabase } from "./PluginDeletionParticipant.js";
/** Same-host coverage for current Gateway entry points, using full original runtime drain. */
export function createNativePluginDeletionCoverage(input) {
    return {
        seal(target, runtimes) {
            if (!target.operationId)
                throw new Error("Deletion operation binding is missing.");
            input.authority.assertOwnerCoverage(runtimes.map(runtime => runtime.resourcesBundle));
            const managedRoot = input.authority.claimDirectory(resolve(input.pilotHome, "plugins"), true);
            if (dirname(target.pluginPath) !== managedRoot || realpathSync(target.pluginPath) !== target.pluginPath
                || lstatSync(target.pluginPath).isSymbolicLink())
                throw new Error("Deletion target is outside the canonical managed root.");
            const original = lstatSync(target.pluginPath, { bigint: true });
            if (!original.isDirectory())
                throw new Error("Deletion source is not a directory.");
            const database = input.participantDatabase ?? resolvePluginDeletionParticipantDatabase();
            const prepared = readPluginDeletionParticipant(database, target.operationId);
            const rootIdentity = lstatSync(managedRoot, { bigint: true });
            if (prepared.operationId !== target.operationId || prepared.phase !== "prepared"
                || prepared.pluginName !== target.pluginName || prepared.pluginPath !== target.pluginPath
                || prepared.managedRoot !== managedRoot || prepared.device !== String(original.dev)
                || prepared.inode !== String(original.ino) || prepared.rootDevice !== String(rootIdentity.dev)
                || prepared.rootInode !== String(rootIdentity.ino))
                throw new Error("Original Web participant target does not match.");
            const manifest = JSON.parse(readFileSync(resolve(target.pluginPath, "manifest.json"), "utf8"));
            if (manifest.name !== target.pluginName)
                throw new Error("Managed plugin manifest identity differs.");
            const configPath = resolve(input.pilotHome, "plugins.json");
            const config = () => {
                try {
                    return JSON.parse(readFileSync(configPath, "utf8"));
                }
                catch (error) {
                    if (error.code === "ENOENT")
                        return {};
                    throw error;
                }
            };
            const originalConfig = JSON.stringify(config()[target.pluginName]);
            input.authority.sealDeletion(target.pluginPath, target.operationId);
            return {
                wholeRegistryDrain: true,
                runtimes,
                async drain() { input.authority.assertDirectory(managedRoot); },
                async reconcile(outcome) {
                    input.authority.assertDirectory(managedRoot);
                    const completed = readPluginDeletionParticipant(database, target.operationId);
                    if (completed.ownerToken !== prepared.ownerToken || completed.phase !== "completed"
                        || completed.outcome !== outcome || completed.subprocessStopped !== true
                        || completed.pluginName !== prepared.pluginName || completed.pluginPath !== prepared.pluginPath
                        || completed.managedRoot !== managedRoot || completed.device !== prepared.device || completed.inode !== prepared.inode) {
                        throw new Error("Original Web completion is unconfirmed.");
                    }
                    if (outcome === "deleted") {
                        try {
                            lstatSync(target.pluginPath);
                            throw new Error("Plugin source still exists.");
                        }
                        catch (error) {
                            if (error.code !== "ENOENT")
                                throw error;
                        }
                        if (Object.hasOwn(config(), target.pluginName))
                            throw new Error("Plugin config removal is unconfirmed.");
                    }
                    else {
                        const current = lstatSync(target.pluginPath, { bigint: true });
                        if (!current.isDirectory() || String(current.dev) !== prepared.device || String(current.ino) !== prepared.inode
                            || realpathSync(target.pluginPath) !== target.pluginPath
                            || JSON.stringify(config()[target.pluginName]) !== originalConfig)
                            throw new Error("Cancelled source/config identity changed.");
                    }
                },
                async release() {
                    // Web can locally release only after this method and the Gateway reply succeed.
                    acknowledgePluginDeletionRelease(database, prepared);
                    input.authority.finishDeletion(target.pluginPath, target.operationId);
                },
            };
        },
    };
}
