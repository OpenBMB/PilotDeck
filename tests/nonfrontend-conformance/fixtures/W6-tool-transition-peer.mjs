import { createInterface } from 'node:readline';

export function runToolTransitionPeer(input, output) {
  const lines = createInterface({ input, crlfDelay: Infinity });
  let state = 'handshake';
  let identity;
  let capabilityCall;
  let replayCount = 0;
  let conflictSeen = false;
  let turnCall;
  let writeChain = Promise.resolve();

  const write = message => {
    writeChain = writeChain.then(() => new Promise((resolve, reject) => {
      output.write(`${JSON.stringify(message)}\n`, error => error ? reject(error) : resolve());
    }));
    return writeChain;
  };
  const response = (request, payload = {}, extra = {}) => write({
    kind: 'response', messageId: `peer-response-${request.messageId}`,
    inReplyTo: request.messageId, requestId: request.requestId, ok: true, payload, ...extra,
  });
  const capabilities = {
    capabilitiesVersion: '2.0', agentLoopPlugins: 2,
    methods: [{ name: 'execute', enabled: true, profiles: ['streaming'], resumeSupport: 'none' }],
  };
  const terminalResult = (sessionId, turnId) => ({
    type: 'success', sessionId, turnId, stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1,
    startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:01.000Z',
  });
  const message = { role: 'assistant', content: [{ type: 'text', text: 'history committed once' }] };
  const sendCapability = () => {
    capabilityCall = {
      kind: 'request', messageId: 'tt02-capability-call', method: 'module_call', module: 'capability', ...identity,
      payload: {
        operation: 'execute', toolCallId: 'tt02-tool-call', name: 'tt02-tool', arguments: { value: 'effect' },
        context: { currentToolCallId: 'tt02-tool-call' },
      },
    };
    state = 'capability';
    return write(capabilityCall);
  };
  const sendTurnPersist = () => {
    turnCall = {
      kind: 'request', messageId: 'tt02-turn-commit', method: 'module_call', module: 'turn', ...identity,
      payload: { operation: 'persist_message', commitOperationId: 'tt02-commit', message },
    };
    state = 'commit';
    return write(turnCall);
  };
  const sendEvents = () => {
    state = 'delivery';
    return write({ kind: 'event', eventType: 'agent.execute.event', streamId: 'tt02-stream', sequence: 0,
      ...identity, final: false, payload: { type: 'assistant_message', sessionId: identity.sessionId, turnId: identity.turnId, message } })
      .then(() => write({ kind: 'event', eventType: 'agent.execute.completed', streamId: 'tt02-stream', sequence: 1,
        ...identity, final: true, outcome: 'completed', payload: { result: terminalResult(identity.sessionId, identity.turnId), messages: [message] } }));
  };

  const handle = async request => {
    if (request.kind === 'request' && request.method === 'hello') {
      return response(request, {}, { protocolVersion: '2.0', moduleId: 'tt02-peer', moduleInstanceId: 'tt02-instance', connectionGeneration: 'tt02-generation', capabilitiesVersion: '2.0' });
    }
    if (request.kind === 'request' && request.method === 'capabilities') return response(request, capabilities, { protocolVersion: '2.0', moduleId: 'tt02-peer', moduleInstanceId: 'tt02-instance', connectionGeneration: 'tt02-generation', capabilitiesVersion: '2.0' });
    if (request.kind === 'request' && request.method === 'execute') {
      identity = { runId: request.runId, operationId: request.operationId, requestId: request.requestId, sessionId: request.sessionId, turnId: request.turnId };
      await response(request, {}, { streamId: 'tt02-stream', cursor: 0 });
      return sendCapability();
    }
    if (request.kind !== 'response') return undefined;
    if (state === 'capability' && request.inReplyTo === capabilityCall.messageId) {
      if (replayCount === 0) {
        replayCount = 1;
        // The first response is intentionally consumed and discarded: this is
        // the response ACK-loss point. The next request is byte-identical.
        return write(capabilityCall);
      }
      if (replayCount === 1) {
        replayCount = 2;
        const conflicting = structuredClone(capabilityCall);
        conflicting.payload.arguments = { value: 'conflict' };
        return write(conflicting);
      }
      if (!conflictSeen) {
        if (request.ok) throw new Error('conflicting replay was accepted');
        conflictSeen = true;
        return write(capabilityCall);
      }
      if (!request.ok) throw new Error('immutable replay was not served from cache');
      return sendTurnPersist();
    }
    if (state === 'commit' && request.inReplyTo === turnCall.messageId) {
      if (!request.ok) throw new Error('commit was rejected');
      return sendEvents();
    }
    return undefined;
  };

  let chain = Promise.resolve();
  lines.on('line', line => {
    if (!line.trim()) return;
    chain = chain.then(() => handle(JSON.parse(line)));
    chain.catch(error => { output.destroy?.(error); });
  });
  return { done: chain, close: () => lines.close() };
}

if (process.argv.includes('--stdio')) {
  runToolTransitionPeer(process.stdin, process.stdout);
}
