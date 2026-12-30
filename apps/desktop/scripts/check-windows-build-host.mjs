const expectedArch = process.argv[2] || 'x64';
if (expectedArch !== 'x64') throw new Error('Windows desktop packages are only published for x64.');
if (process.platform !== 'win32' || process.arch !== expectedArch) {
  throw new Error(`Windows ${expectedArch} packages require a native Windows ${expectedArch} Node.js host; got ${process.platform}/${process.arch}`);
}
console.log(`Verified native Windows ${expectedArch} build host`);
