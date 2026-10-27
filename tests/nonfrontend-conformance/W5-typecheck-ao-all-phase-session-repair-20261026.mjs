import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { createRequire } from 'node:module';
const root='/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';assert.equal(process.cwd(),root);
const out='/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-all-phase-session-repair-20261026',candidate=path.join(out,'fixed/candidate');
const file='src/always-on/protocol/types.ts';assert.equal(fs.existsSync(path.join(candidate,file)),false);
fs.copyFileSync(path.join(root,file),path.join(candidate,file),fs.constants.COPYFILE_EXCL);
const snapshot={file,source:path.join(root,file),bytes:fs.readFileSync(path.join(root,file)),mtime:fs.statSync(path.join(root,file),{bigint:true}).mtimeNs};
const ts=createRequire(import.meta.url)('typescript'),config=ts.readConfigFile(path.join(root,'tsconfig.json'),ts.sys.readFile);
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,candidate),roots=['src/always-on/protocol/phaseSessionKey.ts','src/always-on/storage/AlwaysOnEntitySource.ts'];
const program=ts.createProgram(roots.map(f=>path.join(candidate,f)),{...parsed.options,noEmit:true,incremental:false,baseUrl:candidate});
const diagnostics=[...parsed.errors,...ts.getPreEmitDiagnostics(program)];
const result={diagnostics:diagnostics.length,sources:program.getSourceFiles().length,roots,candidate,additional_type_input:file,
  original_type_refusal_preserved:path.join(out,'types.json'),behavior_rerun:false,
  scope:'Exact fixed adapter/helper type closure;one previously omitted original type-only dependency copied without behavior rerun',
  messages:diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n'))};
fs.writeFileSync(path.join(out,'types-successor.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
fs.writeFileSync(path.join(out,'typecheck-successor.mjs'),fs.readFileSync(new URL(import.meta.url)),{flag:'wx'});
assert.ok(snapshot.bytes.equals(fs.readFileSync(snapshot.source)));assert.equal(snapshot.mtime,fs.statSync(snapshot.source,{bigint:true}).mtimeNs);
console.log(JSON.stringify(result));assert.equal(diagnostics.length,0);
