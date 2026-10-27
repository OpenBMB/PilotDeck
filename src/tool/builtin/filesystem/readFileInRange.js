import { createNodeFsPort } from "../../execution-world/NodeFsPort.js";
const nodeFs = createNodeFsPort();
export async function readFileInRange(filePath, startLine, limit, signal) {
    return nodeFs.readFileInRange(filePath, startLine, limit, signal);
}
