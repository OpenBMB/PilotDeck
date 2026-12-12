// Keep this transport shared by browser and Node clients free of Node imports.
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(
    type: "open" | "message" | "close" | "error",
    listener: (event: { data?: unknown; code?: number; reason?: string }) => void,
    options?: { once?: boolean },
  ): void;
}

export type GatewayConnection<Hello> = {
  ready: Promise<Hello>;
  close: (error?: Error) => void;
};

/** One deadline and one terminal path for both the socket open and the hello exchange. */
export function connectSocket<Hello>(
  socket: WebSocketLike,
  options: {
    hello: string;
    timeoutMs: number;
    onMessage: (raw: string) => Hello | undefined;
    onClose: (error: Error) => void;
  },
): GatewayConnection<Hello> {
  let closed = false;
  let greeted = false;
  let stop: (error: Error, peerClosed?: boolean) => void;
  const ready = new Promise<Hello>((resolve, reject) => {
    const timer = setTimeout(() => stop(new Error("Gateway hello timed out.")), options.timeoutMs);
    stop = (error, peerClosed = false) => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      if (!greeted) reject(error);
      if (!peerClosed) socket.close();
      options.onClose(error);
    };

    socket.addEventListener("close", ({ code, reason }) => {
      const message = greeted
        ? `Gateway WebSocket closed (code=${code ?? "?"}${reason ? `, reason=${reason}` : ""}).`
        : `Gateway closed during hello: ${reason || `code ${code}`}`;
      stop(new Error(message), true);
    }, { once: true });
    socket.addEventListener("error", () => {
      if (!greeted) stop(new Error("Failed to connect to gateway WebSocket."));
    }, { once: true });
    socket.addEventListener("open", () => {
      if (closed) return;
      try {
        socket.send(options.hello);
      } catch {
        stop(new Error("Failed to connect to gateway WebSocket."));
      }
    }, { once: true });
    socket.addEventListener("message", ({ data }) => {
      if (closed) return;
      try {
        const hello = options.onMessage(String(data ?? ""));
        if (hello !== undefined && !greeted) {
          greeted = true;
          clearTimeout(timer);
          resolve(hello);
        }
      } catch {
        stop(new Error("Gateway WebSocket closed (invalid message)."));
      }
    });
  });
  return { ready, close: (error = new Error("Gateway WebSocket closed.")) => stop(error) };
}
