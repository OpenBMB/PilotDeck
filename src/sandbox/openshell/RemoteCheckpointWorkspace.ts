import { resolve } from "node:path";
import type { CheckpointWorkspace } from "../../session/checkpoints/CheckpointWorkspace.js";
import type { FileVersion } from "../../session/checkpoints/types.js";
import type { SessionExecutionHandle } from "../SessionExecutionProvider.js";

/** Short remote transactions never resolve checkpoint paths through the host filesystem. */
export function createRemoteCheckpointWorkspace(
  root: string,
  acquire: () => Promise<SessionExecutionHandle>,
): CheckpointWorkspace {
  async function call<T>(op: string, path: string, input: Record<string, unknown> = {}): Promise<T> {
    const handle = await acquire();
    const result = await handle.world.subprocess.executeFile!({
      executable: "node", args: ["-e", WORKER], cwd: root, env: {},
      stdin: JSON.stringify({ op, path, ...input }), timeoutMs: 30_000,
    });
    if (result.exitCode !== 0) throw new Error(`Remote checkpoint operation failed: ${result.stderr}`);
    const reply = JSON.parse(result.stdout) as { value: T; error?: { message: string; code?: string } };
    if (reply.error) throw Object.assign(new Error(reply.error.message), { code: reply.error.code });
    return reply.value;
  }
  return {
    async resolve(path) { await call("resolve", path); return resolve(root, path); },
    async capture(path) {
      const result = await call<{ version: FileVersion; bytes?: string }>("capture", path);
      return { version: result.version, content: result.bytes === undefined ? undefined : Buffer.from(result.bytes, "base64") };
    },
    entries: path => call("entries", path),
    async apply(path, version, content) {
      await call("apply", path, { version, bytes: content && Buffer.from(content).toString("base64") });
    },
  };
}

const WORKER = String.raw`
const fs=require('node:fs/promises'),path=require('node:path'),{constants}=require('node:fs');
const {createHash,randomUUID}=require('node:crypto');
const digest=b=>createHash('sha256').update(b).digest('hex');
const root='/workspace';
async function target(p){
 if(!p||p.includes('\0')||path.isAbsolute(p)||p.split(/[\\/]/).some(x=>x==='..'||x==='.git'))throw Error('Invalid checkpoint path');
 const t=path.resolve(root,p);if(!t.startsWith(root+'/'))throw Error('Checkpoint path escapes workspace');
 for(let d=path.dirname(t);d!==root;d=path.dirname(d)){
  const s=await fs.lstat(d).catch(e=>{if(e.code==='ENOENT')return;throw e});
  if(s&&(!s.isDirectory()||s.isSymbolicLink()))throw Error('Unsafe checkpoint parent');
 }
 if(await fs.realpath(root)!==root)throw Error('Workspace moved');
 return t;
}
const stat=p=>fs.lstat(p).catch(e=>{if(e.code==='ENOENT')return;throw e});
const fingerprint=s=>digest(Buffer.from(JSON.stringify([s.dev,s.ino,s.size,s.mode,s.mtimeMs,s.ctimeMs])));
(async()=>{
 let text='';for await(const b of process.stdin)text+=b;const r=JSON.parse(text);let value;
 const t=r.op==='entries'&&r.path===''?root:await target(r.path);
 if(r.op==='resolve')value=true;
 else if(r.op==='entries'){
  if(t!==root){const s=await fs.lstat(t);if(!s.isDirectory()||s.isSymbolicLink())throw Error('Unsafe directory')}
  value=(await fs.readdir(t,{withFileTypes:true})).map(s=>({name:s.name,directory:s.isDirectory()}));
 }else if(r.op==='capture'){
  let result={version:{kind:'unprotected',reason:'File changed during capture'}};
  for(let i=0;i<3;i++){
   const s=await stat(t);if(!s){result={version:{kind:'absent'}};break}
   if(!s.isFile()||s.isSymbolicLink()||s.size>10*1024*1024){result={version:{kind:'unprotected',reason:'Non-regular or oversized file',fingerprint:fingerprint(s)}};break}
   const f=await fs.open(t,constants.O_RDONLY|constants.O_NOFOLLOW);let b;
   try{const opened=await f.stat();if(opened.ino!==s.ino||!opened.isFile())continue;b=await f.readFile()}finally{await f.close()}
   const after=await stat(t);if(!after||fingerprint(after)!==fingerprint(s))continue;
   result={version:{kind:'file',hash:digest(b),size:b.length,mode:s.mode&511,binary:b.includes(0),fingerprint:fingerprint(s)},bytes:b.toString('base64')};break;
  }value=result;
 }else if(r.op==='apply'){
  if(r.version.kind==='unprotected')throw Error('Unprotected checkpoint file');
  const current=await stat(t);if(current&&(!current.isFile()||current.isSymbolicLink()))throw Error('Unsafe restore target');
  if(r.version.kind==='absent'){if(current)await fs.unlink(t)}
  else{
   await fs.mkdir(path.dirname(t),{recursive:true});const tmp=path.join(path.dirname(t),'.pilotdeck-restore-'+randomUUID());
   try{
    await fs.writeFile(tmp,Buffer.from(r.bytes,'base64'),{flag:'wx',mode:r.version.mode});
    await fs.chmod(tmp,r.version.mode);await target(r.path);
    const now=await stat(t);if(now&&(!now.isFile()||now.isSymbolicLink()))throw Error('Unsafe restore target');
    await fs.rename(tmp,t);
   }finally{await fs.unlink(tmp).catch(()=>{})}
  }
 }else throw Error('Unknown checkpoint operation');
 process.stdout.write(JSON.stringify({value}));
})().catch(e=>process.stdout.write(JSON.stringify({error:{message:e.message,code:e.code}})));
`;
