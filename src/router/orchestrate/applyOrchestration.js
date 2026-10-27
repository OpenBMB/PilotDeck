export function applyOrchestration(input) {
    const { config } = input;
    console.log(`[autoOrch] input: tier=${input.tier}, isMain=${input.isMainAgent}, alreadyOrch=${input.alreadyOrchestrating}, triggerTiers=${config.triggerTiers}`);
    if (!config.enabled || !input.isMainAgent) {
        return { mutations: {}, applied: false };
    }
    if (!input.alreadyOrchestrating) {
        const triggerTiers = config.triggerTiers ?? [];
        if (triggerTiers.length > 0 && (!input.tier || !triggerTiers.includes(input.tier))) {
            console.log(`[autoOrch] tier "${input.tier}" not in triggerTiers, skipping`);
            return { mutations: {}, applied: false };
        }
    }
    const mutations = {
        orchestrationActivated: {
            tier: input.tier ?? "main",
            continued: input.alreadyOrchestrating === true,
        },
    };
    console.log(`[autoOrch] orchestration active: continued=${input.alreadyOrchestrating === true}`);
    return {
        mutations,
        applied: true,
    };
}
