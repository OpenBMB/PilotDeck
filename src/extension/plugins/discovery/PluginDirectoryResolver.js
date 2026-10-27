import { getPilotExtensionPaths } from "../../../pilot/paths.js";
export function resolvePluginDirectories(input) {
    return getPilotExtensionPaths(input.projectRoot, input.pilotHome);
}
