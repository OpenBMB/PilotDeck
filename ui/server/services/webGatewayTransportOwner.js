import {GatewayWsClient, RemoteGateway} from '../../../src/gateway/index.js';

/** Owns successful Web client transports, including connections finishing during stop. */
export function createWebGatewayTransportOwner() {
  const transports = new Set();
  const pending = new Set();
  let stopping = false;
  let disposal;

  const close = async transport => {
    try {
      transport.client.close();
      await transport.closed;
    } finally {
      transports.delete(transport);
    }
  };

  const connect = options => {
    if (stopping) return Promise.reject(new Error('Web Gateway transport is shutting down.'));
    const client = new GatewayWsClient(options);
    const attempt = (async () => {
      try {
        await client.connect();
      } catch (error) {
        client.close();
        throw error;
      }
      let disconnected;
      const transport = {client, closed: new Promise(resolve => {disconnected = resolve;})};
      transports.add(transport);
      client.onDisconnect(() => {transports.delete(transport); disconnected();});
      if (stopping) {
        await close(transport);
        throw new Error('Web Gateway transport is shutting down.');
      }
      return new RemoteGateway(client);
    })();
    pending.add(attempt);
    const settled = () => {pending.delete(attempt);};
    void attempt.then(settled, settled);
    return attempt;
  };

  const disposeAsync = () => {
    if (disposal) return disposal;
    stopping = true;
    disposal = (async () => {
      await Promise.allSettled([...pending]);
      const results = await Promise.allSettled([...transports].map(close));
      const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
      if (errors.length) throw new AggregateError(errors, 'Web Gateway transport close is unconfirmed');
    })();
    return disposal;
  };

  return {connect, disposeAsync};
}
