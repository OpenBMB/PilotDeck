import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { lstatSync, readdirSync, readFileSync, readlinkSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative, resolve } from 'node:path';
const b = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-b';
const c = b.replace(/-b$/, '-c'); mkdirSync(c);
execFileSync('cp', ['-cR', join(b, 'candidate'), join(c, 'candidate')]);
execFileSync('cp', ['-cR', join(b, 'historical'), join(c, 'historical')]);
const manifest = JSON.parse(readFileSync(join(b, 'candidate.json'))), previous=manifest.candidate;
const candidate=join(c,'candidate'), changes=[];
function visit(dir) { for (const name of readdirSync(dir)) {
  const path=join(dir,name),info=lstatSync(path);
  if(info.isDirectory()) visit(path);
  else if(info.isSymbolicLink()) {
    const target=readlinkSync(path),resolved=resolve(dir,target);
    if(resolved.startsWith(process.cwd()+'/')) {
      const local=relative(process.cwd(),resolved),replacement=join(candidate,local);
      unlinkSync(path); symlinkSync(relative(dirname(path),replacement),path);
      changes.push({path,target,replacement});
    } else if(!resolved.startsWith(candidate+'/')) throw new Error('unrecognized external link '+path+':'+target);
  }
} }
visit(join(candidate,'node_modules'));
manifest.candidate=candidate; manifest.predecessor=join(b,'candidate.json');
manifest.sources=manifest.sources.map(row=>({...row,copy:row.copy.replace(previous,candidate)}));
manifest.controls=manifest.controls.map(row=>({...row,copy:row.copy.replace(previous,candidate)}));
manifest.external_dependencies='Private copied dependencies; absolute workspace symlinks relocated to same candidate-local package targets before all c executions.';
writeFileSync(join(c,'candidate.json'),JSON.stringify(manifest,null,2)+'\n');
const preserved=JSON.parse(readFileSync(join(b,'preservation.json'))).map(row=>({...row,copy:row.copy.replace(b,c)}));
writeFileSync(join(c,'preservation.json'),JSON.stringify(preserved,null,2)+'\n');
writeFileSync(join(c,'dependency-relocations.json'),JSON.stringify(changes,null,2)+'\n');
console.log(JSON.stringify({c,relocations:changes.length}));
