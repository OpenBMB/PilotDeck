import { logUiServerCatch } from "../utils/catchLog.js";
/**
 * Keep one shared Gateway connection while allowing a closed instance to be
 * replaced. The expected-instance guard prevents a late close event from an
 * older socket from invalidating a newer connection.
 */
export function createGatewayConnectionCache({
  connect,
  onConnected = () => {},
  onDisconnected = () => {},
  onInvalidated = () => {},
  shouldReconnect = () => false,
  reconnectBaseDelayMs = 1000,
  reconnectMaxDelayMs = 30000,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
}) {
  let pending = null;
  let current = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let reconnectStopped = false;
  let reconnectStopping;

  const notify = (observer, ...args) => {
    try {
      observer(...args);
    } catch (error) {
      logUiServerCatch('ui/server/services/gatewayConnectionCache.js:notify', error);
    }
  };

  const clearScheduledReconnect = () => {
    if (reconnectTimer === null) return;
    clearTimeoutFn(reconnectTimer);
    reconnectTimer = null;
  };

  const invalidate = (expectedGateway) => {
    if (expectedGateway && current !== expectedGateway) return false;
    const invalidatedGateway = current;
    pending = null;
    current = null;
    if (invalidatedGateway) notify(onInvalidated, invalidatedGateway);
    return true;
  };

  const scheduleReconnect = () => {
    if (reconnectStopped || pending || current || reconnectTimer !== null || !shouldReconnect()) return;
    const delay = Math.min(
      reconnectMaxDelayMs,
      reconnectBaseDelayMs * (2 ** reconnectAttempt),
    );
    reconnectAttempt += 1;
    reconnectTimer = setTimeoutFn(() => {
      reconnectTimer = null;
      if (reconnectStopped) return;
      void get().catch((__pilotdeckCaught) => { logUiServerCatch("ui/server/services/gatewayConnectionCache.js:46", __pilotdeckCaught);
        // `get` schedules the next bounded retry while subscribers still exist.
      });
    }, delay);
    reconnectTimer?.unref?.();
  };

  const get = () => {
    if (pending) return pending;
    clearScheduledReconnect();

    const attempt = Promise.resolve()
      .then(() => connect())
      .then((gateway) => {
        if (pending !== attempt) return gateway;
        current = gateway;
        reconnectAttempt = 0;
        gateway.onDisconnect?.((error) => {
          if (!invalidate(gateway)) return;
          notify(onDisconnected, error, gateway);
          scheduleReconnect();
        });
        if (!reconnectStopped && pending === attempt && current === gateway) onConnected(gateway);
        return gateway;
      })
      .catch((error) => { logUiServerCatch("ui/server/services/gatewayConnectionCache.js:57", error);
        if (pending === attempt) {
          invalidate();
          scheduleReconnect();
        }
        throw error;
      });

    pending = attempt;
    return attempt;
  };

  return {
    get,
    invalidate,
    current: () => current,
    stopReconnecting: () => {
      if (reconnectStopping) return reconnectStopping;
      reconnectStopped = true;
      clearScheduledReconnect();
      // Existing callers retain their setup result; stopping recovery does not
      // close a transport still serving an admitted request.
      reconnectStopping = pending ? pending.then(() => {}, () => {}) : Promise.resolve();
      return reconnectStopping;
    },
  };
}
