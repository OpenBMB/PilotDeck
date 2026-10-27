import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
// SQLite owns lock recovery, including process death. Never unlink this database:
// replacing its inode would allow two independent lock owners.
export async function withCronStoreLock(rootDir, mutation, timeoutMs = 30_000) {
    return withStoreWriteLock(rootDir, mutation, timeoutMs);
}
