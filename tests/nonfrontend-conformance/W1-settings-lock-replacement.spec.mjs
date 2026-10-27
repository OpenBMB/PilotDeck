import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {syncBuiltinESMExports} from 'node:module';

const root=process.env.W1_RUNTIME_ROOT;
const {updatePilotLocalSettings}=await import(pathToFileURL(join(root,'dist/src/pilot/config/updateLocalSettings.js')));
const config='schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: https://fixture.invalid/v1\n      apiKey: fixture\n      models:\n        test: {}\n';

for(const timing of ['after-close','before-cleanup'])test(`settings cleanup retains replacement owner ${timing}`,async t=>{
  const home=await fs.mkdtemp(join(process.env.TMPDIR,'W1-lock-replace-'));
  t.after(()=>fs.rm(home,{recursive:true,force:true}));
  const file=join(home,'pilotdeck.yaml'),lockPath=file+'.settings.lock';
  await fs.writeFile(file,config);
  const originalOpen=fs.open;
  let replaced=false;
  const replace=async()=>{
    await fs.rm(lockPath,{force:true});
    const replacement=await originalOpen(lockPath,'wx');
    await replacement.writeFile('replacement owner');
    await replacement.close();replaced=true;
  };
  fs.open=async(...args)=>{
    const handle=await originalOpen(...args);
    if(args[0]===lockPath){
      const close=handle.close.bind(handle);
      handle.close=async()=>{await close();if(timing==='after-close')await replace();};
      if(timing==='before-cleanup')await replace();
    }
    return handle;
  };
  syncBuiltinESMExports();
  try {
    await updatePilotLocalSettings({env:{PILOT_HOME:home},settings:{}});
    assert.equal(replaced,true);
    assert.equal(await fs.readFile(lockPath,'utf8'),'replacement owner');
    await assert.rejects(updatePilotLocalSettings({env:{PILOT_HOME:home},settings:{}}),error=>error.code==='LOCAL_SETTINGS_BUSY');
  } finally {fs.open=originalOpen;syncBuiltinESMExports();}
});
