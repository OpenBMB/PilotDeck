export function loadPluginHooks(plugins) {
    const settings = {};
    for (const plugin of plugins) {
        const sources = [
            plugin.hooksConfig,
            ...(plugin.hookContributions ?? []).map((contribution) => contribution.hooks),
        ];
        for (const source of sources) {
            for (const [event, matchers] of Object.entries(source ?? {})) {
                settings[event] = [
                    ...(settings[event] ?? []),
                    ...matchers.map((matcher) => ({
                        ...matcher,
                        pluginName: plugin.name,
                        pluginId: `${plugin.name}@${plugin.source}`,
                        pluginRoot: plugin.path,
                    })),
                ];
            }
        }
    }
    return settings;
}
