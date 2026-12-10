import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import vm from 'node:vm';

const root=await mkdtemp(path.join(process.env.TMPDIR||os.tmpdir(),'dashboard-bridge-'));
try {
  const bridge=await readFile('dist/android-bridge.js','utf8');
  let alerts=[], exported, cancelExport=false;
  const local=p=>path.join(root,p);
  const native={storage(op,input){
    const [p,v,o]=JSON.parse(input);const file=local(p);
    try {
      const impl={
        sha256:()=>crypto.createHash('sha256').update(p).digest('hex'),
        read:()=>fs.readFileSync(file,'utf8'),write:()=>fs.writeFileSync(file,v,o),mkdir:()=>fs.mkdirSync(file,{recursive:true}),
        rename:()=>fs.renameSync(file,local(v)),unlink:()=>fs.unlinkSync(file),link:()=>fs.linkSync(file,local(v)),
        copy:()=>fs.copyFileSync(file,local(v),fs.constants.COPYFILE_EXCL),
        list:()=>fs.readdirSync(file,{withFileTypes:true}).map(e=>({name:e.name,file:e.isFile()}))
      };
      return JSON.stringify({value:impl[op]()??true});
    }catch(e){return JSON.stringify({error:e.message,code:e.code});}
  },action(op,input){if(op==='saveAlerts')alerts=JSON.parse(input);return JSON.stringify({value:alerts});},
  picker(id,kind,name,contents){assert.equal(kind,'export');if(!cancelExport)exported=JSON.parse(contents);queueMicrotask(()=>window.dashboardNativeResult(id,JSON.stringify({value:cancelExport?null:name})));}};
  let window;
  const restart=()=>{window={DashboardNative:native,crypto};vm.runInNewContext(bridge,{window,crypto,console,structuredClone,TextEncoder,TextDecoder});};
  restart();
  const call=async(op,...args)=>{const r=await window.dashboard.call(op,...args);assert.equal(r.error,undefined,`${op}: ${r.error}`);return r.value;};
  assert.equal((await call('list')).tasks.length,0);
  const group=await call('createGroup','Tablet');
  const task=await call('create',{title:'Review notes',group_id:group.id,due:'2027-01-20',body:'- [ ] Review notes\n',recurrence:{frequency:'weekly',weekdays:[3],template:'- [ ] Review notes\n'}});
  const done=await call('update',task.id,{status:'done'},task.revision);
  assert.ok(done.next_occurrence);
  await call('update',done.id,{archived:true},done.revision);
  await call('saveAlerts',[{id:'reminder',title:'Document'}]);
  restart();
  assert.equal((await call('list')).tasks.length,2);
  assert.equal((await call('listAlerts'))[0].title,'Document');
  cancelExport=true;
  assert.equal(await call('exportArchive'),null);
  assert.equal((await call('list')).tasks.filter(t=>t.archived).length,1);
  cancelExport=false;
  assert.equal((await call('exportArchive')).clearedCount,1);
  assert.match(exported.tasks[0].markdown,/Review notes/);
  assert.equal((await call('list',true)).tasks[0].id,task.id);
  await call('restore',task.id);
  assert.equal((await call('list')).tasks.length,2);
  console.log('Bundled Android JS bridge passed with a filesystem test double: Markdown, recurrence, persistence, alerts, archive cancellation/export and Recovery.');
}finally{await rm(root,{recursive:true,force:true});}
