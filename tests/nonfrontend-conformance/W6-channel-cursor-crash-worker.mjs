import { readFile } from 'node:fs/promises';
import { ILinkClient } from 'weixin-ilink';
import { WeixinChannel } from '../../src/adapters/channel/weixin/WeixinChannel.ts';

const [mode, credentialsPath] = process.argv.slice(2);
if (mode === 'hold') {
  const channel = new WeixinChannel({ credentialsPath });
  let submissions = 0;
  channel.extractIncomingMessage = async () => {
    process.send({ type: 'extraction-held', submissions });
    await new Promise(() => {});
  };
  await channel.start({ gateway: { async *submitTurn() { submissions++; } },
    logger: { info() {}, warn() {}, error() {} } });
} else if (mode === 'restore') {
  const saved = JSON.parse(await readFile(credentialsPath, 'utf8'));
  const client = new ILinkClient({ baseUrl: saved.baseUrl, token: saved.botToken, longPollTimeoutMs: 1000 });
  client.cursor = saved.cursor;
  await client.poll();
  process.send({ type: 'restored', cursor: client.cursor });
  process.disconnect();
} else {
  throw new Error('Unknown worker mode: ' + mode);
}
