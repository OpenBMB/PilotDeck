import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { ILinkClient } from 'weixin-ilink';
import { WeixinChannel } from '../../src/adapters/channel/weixin/WeixinChannel.ts';

test('W6 native Weixin poll cursor persists before held inbound admission and restores independently', async t => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'poll-cursor-'));
  const credentialsPath = join(root, 'credentials.json');
  const requests = [];
  let heldResponse;
  let secondEntered;
  const secondPoll = new Promise(resolve => { secondEntered = resolve; });
  let extractionEntered;
  const extracted = new Promise(resolve => { extractionEntered = resolve; });
  let releaseExtraction;
  const extraction = new Promise(resolve => { releaseExtraction = resolve; });
  let submissions = 0;
  const receiver = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    assert.equal(request.url, '/ilink/bot/getupdates');
    requests.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if (requests.length === 1) {
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ret: 0,
        get_updates_buf: 'after-polled-message', msgs: [{ message_type: 1, from_user_id: 'original-user',
          context_token: 'original-context', message_id: 'original-message' }] }));
    } else if (requests.length === 2) {
      heldResponse = response;
      secondEntered();
    } else {
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ret: 0,
        get_updates_buf: 'after-polled-message', msgs: [] }));
    }
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const credentials = { baseUrl: `http://127.0.0.1:${receiver.address().port}`,
    botToken: 'local-fixture-only', accountId: 'local-account', cursor: 'before-polled-message' };
  await writeFile(credentialsPath, JSON.stringify(credentials));
  const channel = new WeixinChannel({ credentialsPath });
  t.mock.method(channel, 'extractIncomingMessage', async () => {
    extractionEntered();
    await extraction;
    return { text: 'held original input', attachments: [] };
  });
  let handle;
  let stopping;
  try {
    handle = await channel.start({ gateway: { async *submitTurn() { submissions++; } },
      logger: { info() {}, warn() {}, error() {} } });
    await extracted;
    await secondPoll;
    const saved = JSON.parse(await readFile(credentialsPath, 'utf8'));
    assert.equal(saved.cursor, 'after-polled-message');
    assert.equal(submissions, 0, 'cursor is saved while original input is not yet submitted');
    assert.deepEqual(requests.map(row => row.get_updates_buf), ['before-polled-message', 'after-polled-message']);
    let settled = false;
    stopping = handle.stop();
    void stopping.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false, 'stop retains admitted extraction/poll ownership');
    releaseExtraction();
    heldResponse.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ret: 0,
      get_updates_buf: 'after-polled-message', msgs: [] }));
    await stopping;
    assert.equal(submissions, 0, 'retired input is not submitted after stop');
    const reopened = JSON.parse(await readFile(credentialsPath, 'utf8'));
    const coldClient = new ILinkClient({ baseUrl: reopened.baseUrl, token: reopened.botToken, longPollTimeoutMs: 1000 });
    coldClient.cursor = reopened.cursor;
    await coldClient.poll();
    assert.equal(requests.length, 3);
    assert.equal(requests[2].get_updates_buf, 'after-polled-message');
    assert.equal(submissions, 0);
    console.log('W6_CHANNEL_CURSOR ' + JSON.stringify({
      requestCursors: requests.map(row => row.get_updates_buf), persistedBeforeAdmission: saved.cursor,
      submissionsBeforeAndAfterStop: submissions, stopWaited: true, coldClientCursor: coldClient.cursor,
      boundary: 'Actual original WeixinChannel and installed ILinkClient over controlled loopback polling. Extraction held at original seam; no actual Session commit, deployed platform replay/dedup, process crash or durable business watermark proof.' }));
  } finally {
    releaseExtraction();
    if (heldResponse && !heldResponse.writableEnded) heldResponse.end(JSON.stringify({ ret: 0, msgs: [] }));
    await (stopping ?? handle?.stop());
    receiver.closeAllConnections();
    await new Promise(resolve => receiver.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
