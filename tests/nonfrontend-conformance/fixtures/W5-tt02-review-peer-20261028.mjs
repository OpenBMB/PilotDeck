import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { Transform } from 'node:stream';
import { runToolTransitionPeer as runOriginalPeer } from './W5-tt02-original-peer-library-20261028.mjs';

export function runToolTransitionPeer(input, output) {
  let pending = '';
  let originalResponse;
  let responses = 0;
  const inspected = new Transform({
    transform(chunk, encoding, callback) {
      try {
        pending += chunk.toString();
        for (;;) {
          const end = pending.indexOf('\n');
          if (end < 0) break;
          const line = pending.slice(0, end);
          pending = pending.slice(end + 1);
          if (line.trim()) {
            const message = JSON.parse(line);
            if (message.kind === 'response' && message.inReplyTo === 'tt02-capability-call') {
              responses++;
              if (responses === 1) {
                assert.equal(message.ok, true);
                assert.ok(message.payload);
                originalResponse = line;
              } else if (responses === 3) {
                assert.equal(message.ok, false);
                assert.equal(message.code, 'HOST_MODULE_FAILED');
                assert.equal(Object.hasOwn(message, 'payload'), false);
                assert.match(message.error.message, /conflicting immutable identity/);
              } else {
                assert.ok(responses === 2 || responses === 4);
                assert.equal(line, originalResponse, 'Replay must preserve the entire original response');
              }
              if (responses === 4) {
                assert.ok(process.env.W5_TT02_MARKERS);
                appendFileSync(process.env.W5_TT02_MARKERS, JSON.stringify({
                  profile: process.argv.includes('--stdio') ? 'stdio' : 'tcp',
                  responses, byteIdenticalReplays: 2, conflictWithoutPayload: true,
                  originalMessageId: message.messageId,
                }) + '\n');
              }
            }
          }
          this.push(line + '\n');
        }
        callback();
      } catch (error) {
        output.destroy(error);
        callback(error);
      }
    },
  });
  inspected.on('error', () => {});
  input.pipe(inspected);
  return runOriginalPeer(inspected, output);
}

if (process.argv.includes('--stdio')) runToolTransitionPeer(process.stdin, process.stdout);
