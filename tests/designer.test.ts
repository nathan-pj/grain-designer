import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { buildGeneratorGroups } from '../src/generator-groups';
import { makeGeneratorTab } from '../src/generator-tabs';

test('designer names are never interpreted as campaign metadata',()=>{
 const a=makeGeneratorTab({prompt:'',count:1,referenceIds:[]});
 assert.deepEqual(buildGeneratorGroups([{...a,name:'Study - E:Designer - V1'},{...a,id:'other',name:'Study - E:Designer - V2'}]),[]);
});
test('clean server has isolated empty state and saves keys without exposing them',async()=>{
 const home=mkdtempSync(path.join(os.tmpdir(),'grain-designer-test-'));
 const port=14329;
 const server=spawn(process.execPath,['--import','tsx','server/index.ts'],{env:{...process.env,GRAIN_HOME:home,STUDIO_DATA_DIR:path.join(home,'data'),PORT:String(port),SUME_API_KEY:'',FAL_KEY:''},stdio:'ignore'});
 const base=`http://127.0.0.1:${port}`;
 try{
  let ready=false;
  for(let i=0;i<80;i++){try{const r=await fetch(base+'/api/settings');if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready,'server starts');
  assert.deepEqual(await (await fetch(base+'/api/settings')).json(),{sume:false,fal:false});
  const state=await (await fetch(base+'/api/state')).json();assert.deepEqual(state.assets,{});assert.deepEqual(state.runs,[]);
  const headers={'Content-Type':'application/json','X-Studio-Request':'1'};
  assert.equal((await fetch(base+'/api/sume/key',{method:'PUT',headers,body:JSON.stringify({key:'masked'})})).status,400);
  const fake='sume_live_offline_test_not_a_real_key';
  assert.equal((await fetch(base+'/api/sume/key',{method:'PUT',headers,body:JSON.stringify({key:fake})})).status,200);
  const settings=await (await fetch(base+'/api/settings')).text();assert.ok(!settings.includes(fake));assert.equal(JSON.parse(settings).sume,true);
  assert.equal((await fetch(base+'/api/sume/key',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  const update=await (await fetch(base+'/api/state-updates')).json();
  assert.deepEqual(await (await fetch(base+'/api/state-updates?after='+encodeURIComponent(update.revision))).json(),{revision:update.revision});
 }finally{const ended=once(server,'exit');server.kill();await ended;rmSync(home,{recursive:true,force:true});}
});
