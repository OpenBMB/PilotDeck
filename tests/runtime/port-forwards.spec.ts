import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { PortForwards, validatePort } from '../../src/runtime/workspace/PortForwards.js';

test('forwards bind loopback, surface readiness/failure, and retire only the selected connection', async t => {
  const children: any[] = [], args: string[][] = [];
  const manager = new PortForwards(((executable: string, argv: string[]) => {
    assert.equal(executable, 'ssh'); args.push(argv);
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: () => { child.killed = true; }, killed: false });
    children.push(child); return child;
  }) as any);
  t.after(() => manager.dispose());
  const profile = { id: 'a', name: 'Example', host: 'fixture.example.test' };
  const port = await manager.add(profile, 3000, 43210);
  assert.ok(args[0].includes('127.0.0.1:43210:127.0.0.1:3000'));
  assert.ok(args[0].includes('ExitOnForwardFailure=yes'));
  assert.equal(port.state, 'connecting');
  children[0].stdout.write(args[0].at(-1)!.match(/PILOTDECK_FORWARD_[\w-]+/)![0] + '\n');
  assert.equal(manager.list(profile)[0].state, 'connected');
  assert.equal(manager.list({ ...profile, name: 'Renamed' })[0].state, 'connected');
  assert.equal(children.length, 1);
  const diagnostic = Buffer.from('Connection lost · 连接中断');
  const split = diagnostic.length - 1;
  children[0].stderr.write(diagnostic.subarray(0, split));
  children[0].stderr.write(diagnostic.subarray(split));
  children[0].emit('close', 255);
  assert.equal(manager.list(profile)[0].state, 'reconnecting');
  assert.equal(manager.list(profile)[0].error, 'Connection lost · 连接中断');
  manager.list({ ...profile, port: 2222 });
  assert.equal(children.length, 2); assert.ok(args[1].includes('2222'));
  await manager.add({ ...profile, id: 'b' }, 8000, 43211);
  assert.throws(() => manager.remove('b', port.id), /not found/);
  manager.closeConnection('a');
  assert.equal(children[1].killed, true); assert.equal(children[2].killed, false);
  assert.deepEqual(manager.list(profile), []);
});

test('port input rejects malformed destinations and never interpolates arbitrary hosts', () => {
  for (const value of [null, '3000', -1, 65536, 1.2, NaN, Infinity, '3000:example.test:22']) assert.throws(() => validatePort(value));
  assert.equal(validatePort(0, true), 0); assert.throws(() => validatePort(0));
});
