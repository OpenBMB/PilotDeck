import "../mcp/D-phase4-discovery-readiness.spec.js";
import "../mcp/D-phase4-discovery-logging.spec.js";
import "../network/fetch.spec.js";

import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { networkFetchJson, networkPostJson } from "../../src/network/fetch.js";

test("D-X10 original helpers follow a local redirect and report JSON/status failures without replaying POST", async t => {
  const paths: string[] = [];
  let postBody = "";
  let contentType: string | undefined;
  const server = createServer(async (request, response) => {
    paths.push(request.url!);
    if (request.url === "/redirect") { response.writeHead(302, { location: "/json" }).end(); return; }
    if (request.url === "/json") { response.end('{"ok":true}'); return; }
    if (request.url === "/malformed") { response.end("not JSON"); return; }
    if (request.url === "/post") {
      contentType = request.headers["content-type"];
      for await (const chunk of request) postBody += String(chunk);
      response.writeHead(503).end('{"effect":"unknown"}'); return;
    }
    response.writeHead(404).end("{}");
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  assert.deepEqual((await networkFetchJson(endpoint + "/redirect")).json, { ok: true });
  await assert.rejects(networkFetchJson(endpoint + "/malformed"), { code: "network_fetch_failed" });
  await assert.rejects(networkPostJson(endpoint + "/post", { original: 1 }, {}, { retry: { maxRetries: 0 } }), { code: "network_server_error" });
  assert.equal(postBody, '{"original":1}');
  assert.equal(contentType, "application/json");
  assert.deepEqual(paths, ["/redirect", "/json", "/malformed", "/post"]);
});
