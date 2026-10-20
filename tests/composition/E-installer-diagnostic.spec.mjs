import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

const installer = await readFile(new URL("../../install.sh", import.meta.url), "utf8");
const diagnostics = installer.split("\n").filter(line => line.startsWith("diagnostic() {"));
assert.equal(diagnostics.length, 2, "installer and generated launcher each define their diagnostic");

for (const [index, helper] of diagnostics.entries()) {
  test(`${index === 0 ? "installer" : "launcher"} diagnostic preserves silent and enabled fallback results`, () => {
    for (const enabled of ["0", "1"]) {
      const result = spawnSync("bash", ["-c", `set -euo pipefail\n${helper}\nvalue="$(false || diagnostic 'probe failed')"\n[[ -z "$value" ]]\nprintf 'fallback'`], {
        encoding: "utf8", env: { ...process.env, PILOTDECK_DEBUG: enabled },
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, "fallback");
      assert.equal(result.stderr, enabled === "1" ? "[pilotdeck:debug] probe failed\n" : "");
    }
    const closed = spawnSync("bash", ["-c", `set -euo pipefail\n${helper}\nexec 2>&-\nvalue="$(false || diagnostic 'probe failed')"\n[[ -z "$value" ]]\nprintf 'fallback'`], {
      encoding: "utf8", env: { ...process.env, PILOTDECK_DEBUG: "1" },
    });
    assert.equal(closed.status, 0);
    assert.equal(closed.stdout, "fallback");
  });
}
