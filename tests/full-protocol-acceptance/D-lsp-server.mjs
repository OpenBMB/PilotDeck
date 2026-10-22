import { appendFileSync } from "node:fs";
appendFileSync(process.argv[2], String(process.pid) + "\n");
let buffer = Buffer.alloc(0);
const send = value => {
  const body = Buffer.from(JSON.stringify(value));
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
};
process.stdin.on("data", chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const split = buffer.indexOf("\r\n\r\n");
    if (split < 0) return;
    const length = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, split).toString("ascii"))?.[1]);
    if (!Number.isSafeInteger(length)) process.exit(2);
    if (buffer.length < split + 4 + length) return;
    const message = JSON.parse(buffer.subarray(split + 4, split + 4 + length).toString());
    appendFileSync(process.argv[2] + ".wire", JSON.stringify({ method: message.method, params: message.params }) + "\n");
    buffer = buffer.subarray(split + 4 + length);
    if (message.method === "exit") process.exit(0);
    if (message.id === undefined) continue;
    if (message.method === "initialize") {
      if (process.argv[3] === "stall") continue;
      if (process.argv[3] === "malformed") { process.stdout.write("Content-Length: 1\r\n\r\n{"); continue; }
      send({ jsonrpc: "2.0", id: message.id, result: { capabilities: { hoverProvider: true } } });
    } else {
      const location = { uri: message.params?.textDocument?.uri,
        range: { start: { line: 0, character: 6 }, end: { line: 0, character: 11 } } };
      send({ jsonrpc: "2.0", id: message.id,
        result: message.method === "shutdown" ? null : message.method === "textDocument/hover"
          ? { contents: { kind: "plaintext", value: String(process.pid) } } : [location] });
    }
  }
});
