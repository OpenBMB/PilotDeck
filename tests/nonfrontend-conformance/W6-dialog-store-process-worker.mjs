import { FileGatewayUserDialogStore } from '../../src/gateway/user-dialog/FileGatewayUserDialogStore.ts';

const input = JSON.parse(process.argv[2]);
let clock = new Date(input.now);
const store = new FileGatewayUserDialogStore({ directory: input.directory, now: () => clock });
process.on('message', async message => {
  if (message.method === 'close') {
    process.send({ id: message.id, value: { pid: process.pid } }, () => process.disconnect());
    return;
  }
  try {
    if (message.method === 'setClock') {
      clock = new Date(message.args[0]);
      process.send({ id: message.id, value: true });
    } else {
      const value = await store[message.method](...message.args);
      process.send({ id: message.id, value });
    }
  } catch (error) {
    process.send({ id: message.id, error: String(error) });
  }
});
process.send({ ready: true, pid: process.pid });
