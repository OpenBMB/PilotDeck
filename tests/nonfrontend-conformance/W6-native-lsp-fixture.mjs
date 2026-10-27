let buffer = Buffer.alloc(0);
process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const split = buffer.indexOf('\r\n\r\n');
    if (split < 0) return;
    const size = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, split).toString('ascii'))[1]);
    const start = split + 4;
    if (buffer.length < start + size) return;
    const message = JSON.parse(buffer.subarray(start, start + size).toString('utf8'));
    buffer = buffer.subarray(start + size);
    if (message.method === 'exit') process.exit(0);
    if (message.id === undefined) continue;
    const result = message.method === 'initialize' ? { capabilities: { hoverProvider: true } }
      : message.method === 'textDocument/hover' ? { contents: 'production LSP value' } : null;
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }));
    process.stdout.write('Content-Length: ' + body.length + '\r\n\r\n');
    process.stdout.write(body);
  }
});
