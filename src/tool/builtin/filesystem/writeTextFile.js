import { createNodeFsPort } from "../../execution-world/NodeFsPort.js";
export async function writeTextFile(filePath, content, options, fs = createNodeFsPort()) {
    return (await fs.writeText(filePath, content, options)).action;
}
