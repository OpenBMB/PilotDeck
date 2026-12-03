// Synthetic MCP/LSP stdio server used locally and inside disposable guests.
let buffer = Buffer.alloc(0);
const lsp = process.argv[2] === "lsp";
const send = value => {
  const body = Buffer.from(JSON.stringify(value));
  process.stdout.write(lsp ? `Content-Length: ${body.length}\r\n\r\n` : "");
  process.stdout.write(body);
  if (!lsp) process.stdout.write("\n");
};
const handle = message => {
  if (message.method === "exit") process.exit(0);
  if (message.id === undefined) return;
  let result = {};
  if (message.method === "initialize") result = lsp
    ? { capabilities: { hoverProvider: true, definitionProvider: true, referencesProvider: true, implementationProvider: true } }
    : { protocolVersion: message.params.protocolVersion, capabilities: { tools: { listChanged: true } },
      serverInfo: { name: "fixture", version: "1" } };
  if (message.method === "tools/list") result = { tools: [
    { name: "session", description: "Read synthetic session identity", inputSchema: { type: "object", properties: {} } },
    { name: "blocked", description: "Denied synthetic tool", inputSchema: { type: "object", properties: {} } },
  ] };
  if (message.method === "tools/call") result = { content: [
    { type: "text", text: process.env.SESSION_NAME ?? "unset" },
  ] };
  if (message.method === "textDocument/hover") result = { contents: { kind: "plaintext", value: "fixture-hover" } };
  if (["textDocument/definition", "textDocument/references", "textDocument/implementation"].includes(message.method)) {
    result = [{ uri: message.params.textDocument.uri,
      range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } }];
  }
  if (message.method === "shutdown") result = null;
  send({ jsonrpc: "2.0", id: message.id, result });
};
process.stdin.on("data", bytes => {
  buffer = Buffer.concat([buffer, bytes]);
  for (;;) {
    if (lsp) {
      const split = buffer.indexOf("\r\n\r\n");
      if (split < 0) return;
      const size = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, split).toString())?.[1]);
      if (!Number.isSafeInteger(size)) process.exit(2);
      if (buffer.length < split + 4 + size) return;
      const message = JSON.parse(buffer.subarray(split + 4, split + 4 + size).toString());
      buffer = buffer.subarray(split + 4 + size);
      handle(message);
    } else {
      const end = buffer.indexOf("\n");
      if (end < 0) return;
      const message = JSON.parse(buffer.subarray(0, end).toString());
      buffer = buffer.subarray(end + 1);
      handle(message);
    }
  }
});
