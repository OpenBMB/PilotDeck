import { createNodeFsPort } from "../../tool/execution-world/NodeFsPort.js";
/** Native attachment provider; model projection and MIME policy remain in AttachmentResolver. */
export function createNodeAttachmentPort(fs = createNodeFsPort()) {
    return {
        async stat(path) {
            const metadata = await fs.stat(path);
            return { size: metadata.size };
        },
        async readText(path) {
            const value = await fs.readFile(path, { encoding: "utf8" });
            return typeof value === "string" ? value : Buffer.from(value).toString("utf8");
        },
        async readBytes(path) {
            const value = await fs.readFile(path);
            return typeof value === "string" ? Buffer.from(value, "utf8") : new Uint8Array(value);
        },
    };
}
