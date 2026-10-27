import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

test("Weixin selected credentials path creates its own parent, reloads and saves original cursor", async t => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "weixin-credentials-"));
  const credentialsPath = join(root, "selected", "nested", "credentials.json");
  const directories: string[] = []; const originalMkdir = fs.mkdirSync;
  t.mock.method(fs, "mkdirSync", ((path: string, options: any) => {
    directories.push(path);
    assert.equal(relative(root, path).startsWith(".."), false, "fixture refuses any default HOME write");
    return originalMkdir(path, options);
  }) as any); syncBuiltinESMExports();
  const channel = new WeixinChannel({ credentialsPath });
  const credentials = { baseUrl: "https://controlled.invalid", botToken: "fixture-only", accountId: "fixture-account" };
  try {
    (channel as any).saveCredentials(credentials);
    assert.deepEqual(directories, [dirname(credentialsPath)]);
    assert.deepEqual(JSON.parse(await readFile(credentialsPath, "utf8")), credentials);
    assert.deepEqual((channel as any).loadCredentials(), credentials);
    (channel as any).client = { cursor: "original-cursor" }; (channel as any).saveCursor();
    assert.deepEqual(JSON.parse(await readFile(credentialsPath, "utf8")), { ...credentials, cursor: "original-cursor" });
    assert.deepEqual(directories, [dirname(credentialsPath), dirname(credentialsPath)]);
  } finally { t.mock.restoreAll(); syncBuiltinESMExports(); await rm(root, { recursive: true, force: true }); }
});

test("Weixin credentials read failure and write failure remain nonfatal without acquiring platform client", t => {
  const writes: string[] = []; let clients = 0; let logins = 0;
  t.mock.method(fs, "existsSync", () => true);
  t.mock.method(fs, "readFileSync", (() => { throw new Error("controlled read failure"); }) as any);
  t.mock.method(fs, "mkdirSync", (() => { throw new Error("controlled mkdir failure"); }) as any);
  t.mock.method(fs, "writeFileSync", ((path: string) => { writes.push(path); }) as any); syncBuiltinESMExports();
  try {
    const channel = new WeixinChannel({ credentialsPath: "/controlled/credentials.json", clientFactory() { clients++; throw new Error("must not acquire"); },
      loginWithQR: (async () => { logins++; throw new Error("must not login"); }) as any });
    assert.equal((channel as any).loadCredentials(), null);
    assert.doesNotThrow(() => (channel as any).saveCredentials({ baseUrl: "controlled", botToken: "fixture", accountId: "fixture" }));
    assert.deepEqual(writes, []); assert.equal(clients, 0); assert.equal(logins, 0);
  } finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
});
