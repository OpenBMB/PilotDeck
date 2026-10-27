import assert from 'node:assert/strict';
import { spawn, execFileSync } from './W5-archive-child-process-20261026.mjs';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const revision = process.argv[3] ?? '';
assert.ok(revision === '' || revision === '-b');
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-resource-repair-frozen-20261025-2300' + revision;
const mode = process.argv[2], workspace = process.cwd(), candidate = join(out, 'candidate');
const sourceManifest = JSON.parse(readFileSync(join(prior, 'candidate.json')));
const changed = ['src/extension/plugins/protocol/plugin.ts', 'src/extension/plugins/runtime/PluginRuntime.ts',
  'tests/nonfrontend-conformance/W5-plugin-r70-resource-repair-20261025.spec.ts'];
if (mode === 'freeze') {
  assert.ok(!existsSync(out)); mkdirSync(out);
  execFileSync('cp', ['-cR', join(prior, 'candidate'), candidate]);
  const sources = sourceManifest.sources.map(row => ({ ...row, copy: row.copy.replace(sourceManifest.candidate, candidate), origin: 'FROZEN_1715_C_PREDECESSOR' }));
  for (const file of changed) {
    const source = join(workspace, file), copy = join(candidate, file), info = statSync(source);
    mkdirSync(dirname(copy), { recursive: true }); cpSync(source, copy, { preserveTimestamps: true });
    const index = sources.findIndex(row => row.file === file);
    const row = { file, source, copy, bytes: info.size, source_mtime_ms: info.mtimeMs, origin: 'AUTHORIZED_RESOURCE_REPAIR' };
    if (index < 0) sources.push(row); else sources[index] = row;
  }
  const manifest = { ...sourceManifest, candidate, predecessor: join(prior,'candidate.json'), captured_at: new Date().toISOString(),
    changed, sources, controls: sourceManifest.controls.map(row => ({ ...row, copy: row.copy.replace(sourceManifest.candidate,candidate) })) };
  for (const row of manifest.controls) assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
  writeFileSync(join(out,'candidate.json'), JSON.stringify(manifest,null,2)+'\n');
  console.log(JSON.stringify({ out, changed, sources:sources.length }));
} else if (mode === 'types') {
  const ts = createRequire(join(candidate,'package.json'))('typescript');
  const previous = JSON.parse(readFileSync(join(prior,'types-receipt.json')));
  const roots = [...previous.roots, changed[2]];
  const config = ts.readConfigFile(join(candidate,'tsconfig.json'),ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config,ts.sys,candidate);
  const started_at = new Date().toISOString();
  const program = ts.createProgram(roots.map(file=>join(candidate,file)),{...parsed.options,noEmit:true,incremental:false,declaration:false});
  const diagnostics=ts.getPreEmitDiagnostics(program);
  const raw=ts.formatDiagnostics(diagnostics,{getCanonicalFileName:p=>p,getCurrentDirectory:()=>candidate,getNewLine:()=> '\n'});
  const selected=diagnostics.filter(item=>!item.file||roots.some(file=>item.file.fileName.endsWith('/'+file)));
  const receipt={command:[process.execPath,'tests/nonfrontend-conformance/W5-freeze-r70-resource-repair-20261025.mjs','types',...(revision?[revision]:[])],cwd:workspace,
    candidate,roots,started_at,finished_at:new Date().toISOString(),sources:program.getSourceFiles().length,
    selectedDiagnostics:selected.length,otherDependencyDiagnostics:diagnostics.length-selected.length,exit_code:diagnostics.length?2:0,
    noEmit:true,diagnostics:diagnostics.map(item=>({file:item.file?.fileName,code:item.code,message:ts.flattenDiagnosticMessageText(item.messageText,'\n')}))};
  writeFileSync(join(out,'types-raw.log'),raw+JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  writeFileSync(join(out,'types-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'}); console.log(raw+JSON.stringify(receipt));
  process.exitCode=receipt.exit_code;
} else {
  const manifest=JSON.parse(readFileSync(join(out,'candidate.json')));
  const tests=mode==='original'?manifest.originalTests:mode==='legacy-supplement'?[manifest.extraTest]:mode==='repair'?[changed[2]]:[];
  assert.ok(tests.length);
  for (const dir of ['home','tmp','output']) mkdirSync(join(out,dir),{recursive:true});
  const fd=openSync(join(out,mode+'.log'),'wx');
  const command=[process.execPath,'--import','tsx','--test','--test-concurrency=1','--test-timeout=30000',...tests];
  const env={...process.env,HOME:join(out,'home'),PILOT_HOME:join(out,'home'),TMPDIR:join(out,'tmp'),W5_ARTIFACT_ROOT:join(out,'output'),
    TSX_DISABLE_CACHE:'1',PILOTDECK_TELEMETRY_ENABLED:'0',NO_COLOR:'1'}; delete env.NODE_OPTIONS;
  const before=manifest.sources.map(row=>({file:row.file,bytes:readFileSync(row.copy),mtime:statSync(row.copy).mtimeMs}));
  const started_at=new Date().toISOString();let timeout=false;
  const child=spawn(command[0],command.slice(1),{cwd:candidate,env,stdio:['ignore',fd,fd],detached:true});
  const timer=setTimeout(()=>{timeout=true;process.kill(-child.pid,'SIGTERM');},45000);
  const result=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',(exit_code,signal)=>done({exit_code,signal}));});
  clearTimeout(timer);closeSync(fd);const log=readFileSync(join(out,mode+'.log'),'utf8');
  const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(name=>[name,Number(log.match(new RegExp('^# '+name+' (\\d+)$','m'))?.[1]??0)]));
  const receipt={run_id:'W5-R70-RESOURCE-REPAIR-'+mode.toUpperCase()+'-20261025'+revision.toUpperCase(),command,cwd:candidate,started_at,finished_at:new Date().toISOString(),...result,
    counts,natural_exit:!timeout&&result.signal===null,force_exit:false,timeout,artifact:join(out,mode+'.log'),receipt:join(out,mode+'-receipt.json'),candidate:join(out,'candidate.json'),
    drift:before.filter(row=>!row.bytes.equals(readFileSync(join(candidate,row.file)))||row.mtime!==statSync(join(candidate,row.file)).mtimeMs).map(row=>row.file),
    passing:log.split('\n').filter(x=>/^ok \d+ - /.test(x)),failing:log.split('\n').filter(x=>/^not ok \d+ - /.test(x)),whole_clause_pass:false,parent_acceptance:0};
  writeFileSync(join(out,mode+'-receipt.json'),JSON.stringify(receipt,null,2)+'\n'); console.log(JSON.stringify(receipt,null,2));
}
