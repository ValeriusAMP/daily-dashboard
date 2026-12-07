const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {Repository}=require('../electron/repository.cjs');
async function fixture(t){
 const folder=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'vc-export-test-'));
 t.after(()=>fs.rm(folder,{recursive:true,force:true}));
 const repo=await new Repository(folder).init();
 let task=await repo.create({title:'Monthly work 每月',status:'done',priority:'high',body:'\r\n## Delivered\r\n\r\n- [x] Parent\r\n  - [ ] Follow-up\r\n\r\n| A | B |\r\n| --- | --- |\r\n| 1 | 2 |\r\n'});
 task=await repo.update(task.id,{archived:true,due:'2026-11-30'},task.revision);
 return {repo,task,file:path.join(folder,'tasks',task.filename),destination:path.join(folder,'monthly.json')};
}
test('export retains full Markdown and unknown metadata; only archived tasks move to Recovery after verified save',async t=>{
 const {repo,task,file,destination}=await fixture(t);
 const raw=(await fs.readFile(file,'utf8')).replace('schema_version: 1','schema_version: 1 # keep comment\nclient: Example');await fs.writeFile(file,raw);
 const active=await repo.create({title:'Still active',body:'Do not change'});
 let other=await repo.create({title:'Archived but unfinished',status:'doing'});other=await repo.update(other.id,{archived:true},other.revision);
 const result=await repo.exportArchive(destination),json=JSON.parse(await fs.readFile(destination,'utf8'));
 assert.equal(result.exportedCount,2);assert.equal(result.clearedCount,2);assert.equal(result.retainedCount,0);
 assert.equal(json.schema_version,1);assert.equal(json.kind,'vc-dashboard-archive');assert.equal(json.source,'desktop-markdown');
 assert.deepEqual(json.summary.by_status,{todo:0,doing:1,done:1});assert.equal(json.summary.task_count,2);
 const exported=json.tasks.find(x=>x.id===task.id);assert.equal(exported.markdown,raw);assert.equal(exported.body,task.body);assert.equal(exported.client,'Example');assert.equal(exported.due,'2026-11-30');
 assert.match(json.reporting_notes,/not completion/);assert.equal((await repo.list()).tasks[0].id,active.id);assert.equal((await repo.list(true)).tasks.length,2);
 await repo.restore(task.id);assert.equal((await repo.list()).tasks.find(x=>x.id===task.id).body,task.body);
});
test('empty archive creates no file; unsafe destinations and duplicate IDs never clear documents',async t=>{
 const {repo,task,file,destination}=await fixture(t);
 await assert.rejects(repo.exportArchive(path.join(repo.folder,'.dashboard/settings.json')),/outside/);
 await assert.rejects(repo.exportArchive(file),/JSON/);
 await fs.copyFile(file,path.join(repo.folder,'tasks','duplicate.md'));
 await assert.rejects(repo.exportArchive(destination),/file issues/);await fs.unlink(path.join(repo.folder,'tasks','duplicate.md'));
 await repo.update(task.id,{archived:false},task.revision);
 assert.equal((await repo.exportArchive(destination)).exportedCount,0);await assert.rejects(fs.access(destination));
});
test('failed JSON replacement preserves the original export and all archived Markdown',async t=>{
 const {repo,file,destination}=await fixture(t);await fs.writeFile(destination,'previous export');
 const rename=fs.rename;fs.rename=async(...args)=>{if(args[1]===destination)throw Error('Simulated export disk failure');return rename(...args);};
 try{await assert.rejects(repo.exportArchive(destination),/disk failure/);}finally{fs.rename=rename;}
 assert.equal(await fs.readFile(destination,'utf8'),'previous export');await fs.access(file);assert.equal((await repo.list(true)).tasks.length,0);
 assert.equal((await fs.readdir(repo.folder)).some(name=>name.endsWith('.tmp')),false);
});
test('saved JSON must verify before any archived task is cleared',async t=>{
 const {repo,file,destination}=await fixture(t),readFile=fs.readFile;
 fs.readFile=async(...args)=>args[0]===destination?'unexpected content':readFile(...args);
 try{await assert.rejects(repo.exportArchive(destination),/verified/);}finally{fs.readFile=readFile;}
 await fs.access(file);assert.equal((await repo.list(true)).tasks.length,0);
});
test('external edits during export are retained; the JSON is an honest snapshot',async t=>{
 const {repo,file,destination}=await fixture(t),before=await fs.readFile(file,'utf8'),rename=fs.rename;
 fs.rename=async(...args)=>{const result=await rename(...args);if(args[1]===destination)await fs.appendFile(file,'\nNew external edit');return result;};
 let result;try{result=await repo.exportArchive(destination);}finally{fs.rename=rename;}
 assert.equal(result.clearedCount,0);assert.equal(result.retainedCount,1);
 assert.equal(JSON.parse(await fs.readFile(destination,'utf8')).tasks[0].markdown,before);assert.match(await fs.readFile(file,'utf8'),/New external edit/);
});
test('cleanup failure is reported with a valid JSON and retained Markdown',async t=>{
 const {repo,file,destination}=await fixture(t),rename=fs.rename;
 fs.rename=async(...args)=>{if(args[0]===file)throw Error('File is locked');return rename(...args);};
 let result;try{result=await repo.exportArchive(destination);}finally{fs.rename=rename;}
 assert.equal(result.exportedCount,1);assert.equal(result.clearedCount,0);assert.equal(result.retainedCount,1);
 assert.equal(JSON.parse(await fs.readFile(destination,'utf8')).tasks.length,1);await fs.access(file);
});
test('a task archived after the queued export is left for the next export',async t=>{
 const {repo,destination}=await fixture(t);const later=await repo.create({title:'Next report'});
 const exportPromise=repo.exportArchive(destination),archivePromise=repo.update(later.id,{archived:true},later.revision);
 await Promise.all([exportPromise,archivePromise]);
 assert.equal(JSON.parse(await fs.readFile(destination,'utf8')).tasks.some(t=>t.id===later.id),false);
 assert.equal((await repo.list()).tasks[0].id,later.id);assert.equal((await repo.list()).tasks[0].archived,true);
});
