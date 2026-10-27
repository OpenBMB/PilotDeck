export function discoverBuiltinPlugins(plugins = []) {
    return plugins.filter((plugin) => plugin.source === "builtin");
}
