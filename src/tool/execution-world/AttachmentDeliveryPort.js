import { realpath, stat } from "node:fs/promises";
/** Native Node provider for attachment delivery inspection. */
export function createNodeAttachmentDeliveryPort() {
    return {
        realpath,
        async stat(path) {
            const value = await stat(path);
            return {
                size: value.size,
                kind: value.isFile() ? "file" : value.isDirectory() ? "directory" : "other",
            };
        },
    };
}
