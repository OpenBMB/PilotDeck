const { readFileSync, existsSync } = require('node:fs');
const { resolve, relative, isAbsolute, join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

// A system-wide VC++ installation on a build host can mask an incomplete app.
function verifyWindowsPythonRuntime(root, arch) {
  const expected = require('../../../scripts/python/runtime.json').targets[`win32-${arch}`].msvcp140Sha256;
  const file = join(root, 'python', 'msvcp140.dll');
  if (!existsSync(file) || createHash('sha256').update(readFileSync(file)).digest('hex') !== expected) {
    throw new Error(`Missing or incorrect bundled msvcp140.dll for Windows ${arch}`);
  }
}

/** Runs against the copied payload as well as the build tree. No network or host Python. */
function verifyPythonRuntime(root, platform = process.platform, arch = process.arch) {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.platform !== platform || manifest.arch !== arch
      || !/^3\.12\.\d+$/.test(manifest.version) || !Array.isArray(manifest.modules) || !manifest.modules.length) {
    throw new Error('Invalid bundled Python manifest');
  }
  if (platform === 'win32') verifyWindowsPythonRuntime(root, arch);
  const child = (name) => {
    if (typeof name !== 'string') throw new Error('Missing Python runtime executable');
    const path = resolve(root, name), rel = relative(resolve(root), path);
    if (!rel || rel.startsWith('..') || isAbsolute(rel) || !existsSync(path)) throw new Error('Invalid Python runtime executable');
    return path;
  };
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1' };
  // Import the native extension explicitly. The public package can import
  // successfully even if its selected Rust wheel needs a newer system libc.
  const modules = [...manifest.modules, 'cryptography.hazmat.bindings._rust'];
  const result = JSON.parse(execFileSync(child(manifest.python), ['-I', '-B', '-c',
    `import sys,json,platform,importlib,ssl,sqlite3,venv,ensurepip,pip; from importlib.metadata import version; modules=json.loads(${JSON.stringify(JSON.stringify(modules))}); [importlib.import_module(m) for m in modules]; packages=json.loads(${JSON.stringify(JSON.stringify(Object.keys(manifest.packages)))}); print(json.dumps({"version":platform.python_version(),"platform":sys.platform,"arch":platform.machine(),"packages":{p:version(p) for p in packages}}))`],
  { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
  if (result.version !== manifest.version || result.platform !== platform
      || !(arch === 'arm64' ? /^(arm64|aarch64)$/i : /^(amd64|x86_64)$/i).test(result.arch)
      || Object.entries(manifest.packages).some(([name, version]) => result.packages[name] !== version)) {
    throw new Error('Bundled Python payload does not match its manifest');
  }
  const uv = execFileSync(child(manifest.uv), ['--version'], { env, encoding: 'utf8', windowsHide: true, timeout: 10000 });
  if (!uv.startsWith(`uv ${manifest.uvVersion} `) && uv.trim() !== `uv ${manifest.uvVersion}`) throw new Error('Bundled uv version mismatch');
  return manifest;
}
module.exports = { verifyPythonRuntime, verifyWindowsPythonRuntime };
if (require.main === module) {
  const result = verifyPythonRuntime(resolve(process.argv[2]));
  console.log(`Verified Python ${result.version} and ${Object.keys(result.packages).length} bundled libraries`);
}
