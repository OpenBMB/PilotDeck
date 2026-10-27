import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";

// SQLite owns lock recovery, including process death. Never unlink this database:
// replacing its inode would allow two independent lock owners.
export async function withCronStoreLock<T>(
  rootDir: string,
  mutation: () => Promise<T>,
  timeoutMs = 30_000,
): Promise<T> {
  return withStoreWriteLock(rootDir, mutation, timeoutMs);
}
