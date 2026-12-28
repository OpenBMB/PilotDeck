// Synthetic GB18030 data. Delays exercise separate pipe reads in a real process.
const chunks = process.argv[2] === "ambiguous"
  ? ["c2a9", "bbe1"]
  : ["39a6cc6dc6d5", "cda8", "bbf9", "c4a4", "c4b8", "beed"];

async function main() {
  process.stdout.write('{"NAME":"');
  for (const hex of chunks) {
    await new Promise(resolve => setTimeout(resolve, 300));
    process.stdout.write(Buffer.from(hex, "hex"));
  }
  process.stdout.write('","MATERIALSPEC":"A');
  process.stdout.write(Buffer.from("bcb6", "hex"));
  process.stdout.write('"}\n');
}
main().catch(() => { process.exitCode = 1; });
