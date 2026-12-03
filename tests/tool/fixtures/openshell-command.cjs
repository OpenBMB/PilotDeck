#!/usr/bin/env node
// Protocol fixture only: this does not emulate OS isolation.
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
if (args.includes("--version") || args.includes("-V")) process.exit(0);
if (args.includes("ssh-config")) {
  process.stdout.write("Host fixture\n    User sandbox\n");
  process.exit(0);
}
const control = args[args.indexOf("-S") + 1];
if (args.includes("-M")) {
  fs.writeFileSync(control, "ready");
  setInterval(() => {}, 1000);
} else if (args.includes("-O")) {
  process.exit(fs.existsSync(control) ? 0 : 1);
} else {
  const payload = args.at(-1).match(/'([A-Za-z0-9+/=]+)'$/)?.[1];
  if (!payload) process.exit(2);
  const request = JSON.parse(Buffer.from(payload, "base64"));
  fs.appendFileSync(path.join(path.dirname(control), "requests"), JSON.stringify(request) + "\n");
  if (request.args[1]?.includes("server.listen(process.argv[1]")) {
    process.stdout.write('{"ready":true}\n');
    process.stdin.resume();
    process.stdin.on("end", () => process.exit(0));
  } else if (request.executable === "node") {
    let input = "";
    process.stdin.on("data", chunk => { input += chunk; });
    process.stdin.on("end", () => {
      if (input) {
        const operation = JSON.parse(input);
        process.stdout.write(JSON.stringify({ value: operation.op === "read" ? Buffer.from("remote fixture").toString("base64")
          : operation.op === "realpath" ? operation.path : undefined }));
      }
    });
  } else {
    process.stdout.write("remote fixture");
  }
}
