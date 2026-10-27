import { createHash } from "node:crypto";
export function requestFingerprint(request) {
    return createHash("sha256").update(JSON.stringify(request)).digest("hex");
}
