import { randomUUID } from "node:crypto";
import { createAgentSessionWithStorageAsync } from "../agent/index.js";
import { createProjectSessionCatalog, } from "../session/index.js";
import { InProcessGateway } from "./client/InProcessGateway.js";
import { createGatewaySessionCatalogConsumer } from "./GatewaySessionCatalog.js";
import { SessionRouter, } from "./SessionRouter.js";
export function createGateway(options) {
    const now = options.now ?? (() => new Date());
    const uuid = options.uuid ?? randomUUID;
    const createSession = options.session?.create ?? createDefaultSessionFactory(options);
    const listSessions = options.session?.list ?? createDefaultSessionLister(options);
    const router = new SessionRouter({
        createSession,
        setupSession: options.session?.setup,
        listSessions,
        idleSessionTimeoutMs: options.idleSessionTimeoutMs,
        now,
    });
    return new InProcessGateway(router, {
        invocationLogSink: options.invocationLogSink,
        storageConfigVersion: options.storageConfigVersion,
        now,
        uuid,
        serverInfo: {
            mode: "in_process",
            projectKey: options.projectStorage?.projectRoot,
            ...options.serverInfo,
        },
        cron: options.cron,
    });
}
function createDefaultSessionFactory(options) {
    return async ({ sessionKey }) => {
        if (!options.agent) {
            throw new Error("createGateway requires either session.create or agent options.");
        }
        const { handle } = await createAgentSessionWithStorageAsync({
            ...options.agent,
            sessionId: sessionKey,
            projectStorage: options.projectStorage,
        });
        return handle;
    };
}
function createDefaultSessionLister(options) {
    if (!options.projectStorage) {
        return async () => ({ sessions: [] });
    }
    const catalog = options.session?.catalog ?? createProjectSessionCatalog({
        storageProvider: options.projectStorage.storageProvider,
    });
    return createGatewaySessionCatalogConsumer({
        catalog,
        resolveStorage: () => options.projectStorage,
    });
}
export { InProcessGateway, SessionRouter };
