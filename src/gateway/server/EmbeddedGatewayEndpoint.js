import { GatewayWsConnection, } from "./GatewayWsConnection.js";
/**
 * Creates a local-only Gateway protocol endpoint without binding a TCP port
 * or creating a WebSocket server. Closing it follows the same in-flight turn
 * abort rule as a disconnected WebSocket client.
 */
export function createEmbeddedGatewayEndpoint(options) {
    return new InMemoryGatewayEndpoint(options);
}
class InMemoryGatewayEndpoint {
    inboundHandlers = new Set();
    gatewayMessageListeners = new Set();
    closeHandlers = new Set();
    closed = false;
    constructor(options) {
        const connection = {
            onMessage: (handler) => this.inboundHandlers.add(handler),
            onClose: (handler) => this.closeHandlers.add(handler),
            sendText: (message) => this.emitGatewayMessage(message),
            close: () => this.close(),
        };
        // Keep the server dispatcher alive through the registered connection
        // callbacks; it owns request validation, error mapping and stream finals.
        new GatewayWsConnection(connection, {
            gateway: options.gateway,
            token: options.token,
            serverVersion: options.serverVersion ?? "embedded",
        });
    }
    sendToGateway(message) {
        if (this.closed)
            throw new Error("Embedded Gateway endpoint is closed.");
        for (const handler of this.inboundHandlers)
            handler(message);
    }
    onGatewayMessage(listener) {
        this.gatewayMessageListeners.add(listener);
        return () => this.gatewayMessageListeners.delete(listener);
    }
    onGatewayClose(listener) {
        this.closeHandlers.add(listener);
        return () => this.closeHandlers.delete(listener);
    }
    close() {
        if (this.closed)
            return;
        this.closed = true;
        for (const handler of this.closeHandlers)
            handler();
        this.closeHandlers.clear();
        this.inboundHandlers.clear();
        this.gatewayMessageListeners.clear();
    }
    emitGatewayMessage(message) {
        if (this.closed)
            return;
        queueMicrotask(() => {
            if (this.closed)
                return;
            for (const listener of this.gatewayMessageListeners)
                listener(message);
        });
    }
}
