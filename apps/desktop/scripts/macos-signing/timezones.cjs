const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

// osx-sign includes binary data in its signing queue. Keep TZif resources
// sealed by the enclosing app signature, with no per-file timestamp request.
function timezoneSignIgnore(resources) {
  const relative = 'python-runtime/python/lib/python3.12/site-packages/tzdata/zoneinfo';
  const root = join(resources, relative);
  if (!existsSync(root)) return;
  const magic = Buffer.from('TZif');
  const zones = [];
  function collect(directory, prefix) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!/^[A-Za-z0-9_+-]+$/.test(entry.name)) continue;
      const file = join(directory, entry.name);
      if (entry.isDirectory()) collect(file, prefix + entry.name + '/');
      else if (entry.isFile() && readFileSync(file).subarray(0, 4).equals(magic)) {
        zones.push(prefix + entry.name.replaceAll('+', '\\+'));
      }
    }
  }
  collect(root, '');
  if (zones.length) return '/Contents/Resources/' + relative.replace('.', '\\.') + '/(?:' + zones.join('|') + ')$';
}

module.exports = { timezoneSignIgnore };
