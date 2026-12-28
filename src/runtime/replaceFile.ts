import { promises as fs } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

/** Keep the previous record visible while Windows readers briefly lock the destination. */
export async function replaceFile(temporary: string, destination: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(temporary, destination);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (process.platform !== "win32" || attempt >= 10 ||
          (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY")) throw error;
      await delay(50 * (attempt + 1));
    }
  }
}
