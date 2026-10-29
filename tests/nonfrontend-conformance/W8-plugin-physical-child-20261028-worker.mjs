import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = process.cwd(), config = JSON.parse(fs.readFileSync(path.join(root, 'fixture.json')));
const server = http.createServer((_request, response) => response.end(config.name));
process.on('SIGTERM', () => {
  fs.writeFileSync(path.join(root, 'term.json'), JSON.stringify({pid: process.pid, mode: config.mode}));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
fs.writeFileSync(path.join(root, 'started.json'), JSON.stringify({pid: process.pid, port, mode: config.mode}));
if (config.mode === 'ready-force') process.stdout.write(JSON.stringify({ready: true, port}) + '\n');
const interval = setInterval(() => {
  if (config.mode !== 'held-start' || !fs.existsSync(path.join(root, 'release'))) return;
  clearInterval(interval);
  server.close(() => process.exit(0));
}, 10);
