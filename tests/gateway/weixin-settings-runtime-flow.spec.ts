import test from "node:test";
import assert from "node:assert/strict";
import { bindWeixinLogin } from "../../src/cli/pilotdeckServer.js";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { RemoteGateway } from "../../src/gateway/client/RemoteGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { SessionRouter } from "../../src/gateway/SessionRouter.js";

test("remote Weixin preparation reports unsupported until the host binds channel startup", async (t) => {
  const gateway = new InProcessGateway({ sessionCount: () => 0 } as SessionRouter);
  const server = await startGatewayServer({ gateway, port: 0, token: "synthetic-test-token" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token });
  t.after(async () => {
    client.close();
    await server.close();
  });
  await client.connect();
  const remote = new RemoteGateway(client);
  const request = t.mock.method(client, "request");
  const unsupported = await remote.prepareWeixinLogin();
  assert.equal(unsupported.requested, false);
  assert.equal(unsupported.reason, "unsupported");
  assert.deepEqual(request.mock.calls[0].arguments.slice(0, 2), ["prepare_weixin_login", {}]);

  const hotStart = t.mock.fn(async () => {});
  bindWeixinLogin(gateway, hotStart);
  const result = await remote.prepareWeixinLogin();
  assert.equal(result.requested, true);
  assert.ok(Number.isFinite(Date.parse(result.requestedAt)));
  assert.equal(hotStart.mock.callCount(), 1);
});
