import { resolve } from "node:path";
import { ChannelStatePersistence, FeishuChannel, FeishuSessionMapper, QQChannel, QQSessionMapper, WeComChannel, WeComSessionMapper, WeixinChannel, WeixinSessionMapper, loadEnabledChannels, } from "../adapters/index.js";
/**
 * Native adapter-composition provider for the CLI server.
 *
 * It owns configuration-to-adapter mapping and durable mapper-state wiring.
 * The server remains owner of started channel handles, while Gateway remains
 * owner of all session and turn state.
 */
export class ChannelAdapterBundle {
    state;
    managedChannelKeys = new Set([
        "feishu",
        "weixin",
        "qq",
        "wecom",
    ]);
    loadConfiguredChannels;
    makeFeishu;
    makeWeixin;
    makeQQ;
    makeWeCom;
    constructor(options) {
        this.state = options.statePersistence ?? new ChannelStatePersistence({
            stateDir: resolve(options.pilotHome, "channels"),
        });
        this.loadConfiguredChannels = options.loadEnabledChannels ?? loadEnabledChannels;
        this.makeFeishu = options.createFeishu ?? ((input) => new FeishuChannel(input));
        this.makeWeixin = options.createWeixin ?? ((input) => new WeixinChannel(input));
        this.makeQQ = options.createQQ ?? ((input) => new QQChannel(input));
        this.makeWeCom = options.createWeCom ?? ((input) => new WeComChannel(input));
    }
    async createStartupAdapters(config) {
        const feishu = await this.createFeishu(config);
        const weixin = await this.createWeixin(config);
        const qq = await this.createQQ(config);
        const wecom = await this.createWeCom(config);
        const configured = await this.loadConfiguredChannels(config.adapters);
        for (const channel of configured) {
            this.managedChannelKeys.add(channel.channelKey);
        }
        return {
            ...(feishu ? { feishu } : {}),
            ...(weixin ? { weixin } : {}),
            ...(qq ? { qq } : {}),
            channels: [...configured, ...(wecom ? [wecom] : [])],
        };
    }
    async reload(server, config) {
        const startup = await this.createStartupAdapters(config);
        const wecom = startup.channels.filter((channel) => channel.channelKey === "wecom");
        const configured = startup.channels.filter((channel) => channel.channelKey !== "wecom");
        const result = await server.reconcileChannels({
            channels: [
                ...(startup.feishu ? [startup.feishu] : []),
                ...(startup.weixin ? [startup.weixin] : []),
                ...(startup.qq ? [startup.qq] : []),
                ...wecom,
                ...configured,
            ],
            managedChannelKeys: [...this.managedChannelKeys],
        });
        return [
            ...result.started.map((channelKey) => `${channelKey}=started`),
            ...result.stopped.map((channelKey) => `${channelKey}=stopped`),
        ];
    }
    async hotStartWeixin(server) {
        const saved = await this.state.load("weixin");
        await server.hotStartChannel(this.makeWeixin({
            mapper: saved ? new WeixinSessionMapper(saved) : undefined,
            onStateChange: (state) => this.state.save("weixin", state),
        }));
    }
    flush() {
        return this.state.flush();
    }
    async createFeishu(config) {
        const settings = config.adapters?.feishu;
        if (settings?.enabled !== true)
            return undefined;
        const saved = await this.state.load("feishu");
        return this.makeFeishu({
            appId: settings.appId,
            appSecret: settings.appSecret,
            encryptKey: settings.encryptKey,
            verifyToken: settings.verifyToken,
            connectionMode: settings.connectionMode,
            domainName: settings.domainName,
            permissionMode: settings.permissionMode,
            mapper: saved ? new FeishuSessionMapper(saved) : undefined,
            onStateChange: (state) => this.state.save("feishu", state),
        });
    }
    async createWeixin(config) {
        if (config.adapters?.weixin?.enabled !== true)
            return undefined;
        const saved = await this.state.load("weixin");
        return this.makeWeixin({
            mapper: saved ? new WeixinSessionMapper(saved) : undefined,
            onStateChange: (state) => this.state.save("weixin", state),
        });
    }
    async createQQ(config) {
        const settings = config.adapters?.qq;
        if (settings?.enabled !== true)
            return undefined;
        const saved = await this.state.load("qq");
        return this.makeQQ({
            appId: settings.appId,
            clientSecret: settings.clientSecret,
            allowGroups: settings.allowGroups,
            triggerPrefixes: settings.triggerPrefixes,
            maxMessageLength: settings.maxMessageLength,
            mapper: saved ? new QQSessionMapper(saved) : undefined,
            onStateChange: (state) => this.state.save("qq", state),
        });
    }
    async createWeCom(config) {
        const settings = config.adapters?.wecom;
        if (settings?.enabled !== true)
            return undefined;
        const saved = await this.state.load("wecom");
        return this.makeWeCom({
            botKey: settings.token,
            extra: settings.extra,
            mapper: saved ? new WeComSessionMapper(saved) : undefined,
            onStateChange: (state) => this.state.save("wecom", state),
        });
    }
}
