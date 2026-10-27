import { logCaughtError } from "../../composition/catchLogging.js";
/**
 * Lazily import + instantiate every channel whose config has `enabled: true`.
 * Each entry maps a config key to a dynamic loader for the matching channel folder.
 */
const CHANNEL_LOADERS = {
    telegram: async (cfg) => {
        const { TelegramChannel } = await import("./telegram/TelegramChannel.js");
        return new TelegramChannel({
            token: cfg.token,
            webhookUrl: cfg.webhookUrl,
        });
    },
    discord: async (cfg) => {
        const { DiscordChannel } = await import("./discord/DiscordChannel.js");
        return new DiscordChannel({ token: cfg.token });
    },
    slack: async (cfg) => {
        const { SlackChannel } = await import("./slack/SlackChannel.js");
        return new SlackChannel({
            botToken: cfg.token,
            appToken: cfg.extra?.appToken,
        });
    },
    matrix: async (cfg, options) => {
        const { MatrixChannel } = await import("./matrix/MatrixChannel.js");
        return new MatrixChannel({
            accessToken: cfg.token,
            homeserver: cfg.extra?.homeserver,
            userId: cfg.extra?.userId,
            pilotHome: options.pilotHome,
        });
    },
    mattermost: async (cfg) => {
        const { MattermostChannel } = await import("./mattermost/MattermostChannel.js");
        return new MattermostChannel({
            token: cfg.token,
            serverUrl: cfg.extra?.serverUrl,
            teamId: cfg.extra?.teamId,
        });
    },
    signal: async (cfg) => {
        const { SignalChannel } = await import("./signal/SignalChannel.js");
        return new SignalChannel({
            restUrl: cfg.extra?.restUrl,
            account: cfg.extra?.account,
        });
    },
    whatsapp: async (cfg) => {
        const { WhatsAppChannel } = await import("./whatsapp/WhatsAppChannel.js");
        return new WhatsAppChannel({
            bridgePath: cfg.extra?.bridgePath,
            bridgeUrl: cfg.extra?.bridgeUrl,
        });
    },
    bluebubbles: async (cfg) => {
        const { BlueBubblesChannel } = await import("./bluebubbles/BlueBubblesChannel.js");
        return new BlueBubblesChannel({
            serverUrl: cfg.extra?.serverUrl,
            password: cfg.token ?? cfg.extra?.password,
        });
    },
    dingtalk: async (cfg) => {
        const { DingTalkChannel } = await import("./dingtalk/DingTalkChannel.js");
        return new DingTalkChannel({
            clientId: cfg.extra?.clientId,
            clientSecret: cfg.extra?.clientSecret,
        });
    },
    wecomCallback: async (cfg) => {
        const { WeComCallbackChannel } = await import("./wecom-callback/WeComCallbackChannel.js");
        return new WeComCallbackChannel({
            corpId: cfg.extra?.corpId,
            agentId: cfg.extra?.agentId,
            secret: cfg.extra?.secret,
            token: cfg.token,
            encodingAesKey: cfg.extra?.encodingAesKey,
            port: cfg.extra?.port,
        });
    },
    email: async (cfg) => {
        const { EmailChannel } = await import("./email/EmailChannel.js");
        return new EmailChannel({ extra: cfg.extra });
    },
    sms: async (cfg) => {
        const { SmsChannel } = await import("./sms/SmsChannel.js");
        return new SmsChannel({ extra: cfg.extra });
    },
    homeassistant: async (cfg) => {
        const { HomeAssistantChannel } = await import("./homeassistant/HomeAssistantChannel.js");
        return new HomeAssistantChannel({
            url: cfg.extra?.url,
            token: cfg.token,
        });
    },
    apiServer: async (cfg) => {
        const { ApiServerChannel } = await import("./api-server/ApiServerChannel.js");
        return new ApiServerChannel({
            port: cfg.extra?.port,
            apiKey: cfg.apiKey,
        });
    },
    webhook: async (cfg) => {
        const { WebhookChannel } = await import("./webhook/WebhookChannel.js");
        return new WebhookChannel({
            port: cfg.extra?.port,
            secret: cfg.extra?.secret,
        });
    },
};
export async function loadEnabledChannels(adapters, options = {}) {
    if (!adapters)
        return [];
    const channels = [];
    const failures = [];
    for (const [key, loader] of Object.entries(CHANNEL_LOADERS)) {
        const cfg = adapters[key];
        if (!cfg?.enabled)
            continue;
        try {
            channels.push(await loader(cfg, options));
        }
        catch (e) {
            logCaughtError("adapters/channel/loadEnabledChannels.loadEnabledChannels:134", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {});
            failures.push(new Error(`Enabled channel ${key} failed to load.`, { cause: e }));
        }
    }
    if (failures.length)
        throw new AggregateError(failures, "Enabled channel loading failed.");
    return channels;
}
