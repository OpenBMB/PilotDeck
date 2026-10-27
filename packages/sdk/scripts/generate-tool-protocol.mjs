import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const sdk = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(sdk, "../../src/tool/protocol");
const output = resolve(sdk, "generated/tool-protocol");
// W3 owns this platform-independent dependency closure and its validation rules.
const files = ["errors.ts", "resultFields.ts", "projectedResult.ts"];
const program = ts.createProgram(files.map(file => resolve(source, file)), {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  rootDir: source,
  outDir: output,
  strict: true,
  declaration: true,
  sourceMap: true,
  inlineSources: true,
  skipLibCheck: true,
  types: [],
  noEmitOnError: true,
});
const inputs = program.getSourceFiles().filter(file => !file.isDeclarationFile).map(file => resolve(file.fileName));
if (inputs.length !== files.length || inputs.some(file => !files.some(name => file === resolve(source, name)))) {
  throw new Error("Shared tool projection dependency closure changed; review its SDK packaging boundary.");
}
const emitted = program.emit();
const diagnostics = [...ts.getPreEmitDiagnostics(program), ...emitted.diagnostics];
if (diagnostics.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
  getCurrentDirectory: () => sdk, getCanonicalFileName: file => file, getNewLine: () => "\n",
}));
await mkdir(output, { recursive: true });
await writeFile(resolve(output, "source-map.json"), JSON.stringify({
  owner: "W3", generator: "packages/sdk/scripts/generate-tool-protocol.mjs",
  entry: "assertPilotDeckToolResultProjection", sources: files.map(file => ({
    source: "src/tool/protocol/" + file,
    javascript: "generated/tool-protocol/" + file.replace(/\.ts$/, ".js"),
    declaration: "generated/tool-protocol/" + file.replace(/\.ts$/, ".d.ts"),
    sourceMap: "generated/tool-protocol/" + file.replace(/\.ts$/, ".js.map"),
  })),
}, null, 2) + "\n");
