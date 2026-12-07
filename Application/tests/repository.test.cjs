const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {Repository,parse,validDate}=require('../electron/repository.cjs');
async function fixture(t){const folder=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'vc-dashboard-test-'));t.after(()=>fs.rm(folder,{recursive:true,force:true}));return new Repository(folder).init();}
test('create, move, edit, archive and restart retain Markdown and properties',async t=>{
 const repo=await fixture(t),body='\n## Notes\n\n- [ ] Parent\n  - [x] Child\n\n| A | B |\n|---|---|\n| 1 | 2 |\n';
 let task=await repo.create({title:'AI Projects',status:'todo',priority:'high',body});
 task=await repo.update(task.id,{status:'doing',priority:'low',order:123,due:'2026-12-01'},task.revision);
 assert.equal(task.body,body);assert.equal(task.order,123);
 task=await repo.update(task.id,{archived:true},task.revision);
 const restarted=await new Repository(repo.folder).init();assert.deepEqual((await restarted.list()).tasks[0],task);
 task=await restarted.update(task.id,{archived:false,due:''},task.revision);assert.equal(task.due,undefined);
});
test('metadata moves preserve unknown fields, comments and exact body',async t=>{
 const repo=await fixture(t);let task=await repo.create({title:'Keep me',body:'\r\n## untouched\r\n\r\ntext  \r\n'});const file=path.join(repo.folder,'tasks',task.filename);
 let raw=await fs.readFile(file,'utf8');raw=raw.replace('schema_version: 1','schema_version: 1 # retain this\ncustom_field:\n  nested: value');await fs.writeFile(file,raw);task=(await repo.list()).tasks[0];
 const moved=await repo.update(task.id,{status:'done'},task.revision);const after=await fs.readFile(file,'utf8');assert.match(after,/# retain this/);assert.match(after,/nested: value/);assert.equal(moved.body,task.body);
});
test('external edits reject stale writes and preserve a conflict draft',async t=>{
 const repo=await fixture(t),task=await repo.create({title:'Concurrent'}),file=path.join(repo.folder,'tasks',task.filename);
 await fs.appendFile(file,'external edit\n');await assert.rejects(repo.update(task.id,{body:'my unsaved draft'},task.revision),e=>e.code==='CONFLICT');assert.match(await fs.readFile(file,'utf8'),/external edit/);
 const conflicts=await fs.readdir(path.join(repo.folder,'.dashboard/conflicts'));assert.equal(conflicts.length,1);assert.match(await fs.readFile(path.join(repo.folder,'.dashboard/conflicts',conflicts[0]),'utf8'),/my unsaved draft/);
});
test('delete is recoverable, restore avoids filename reuse',async t=>{
 const repo=await fixture(t),task=await repo.create({title:'Recover'});await repo.remove(task.id,task.revision);assert.equal((await repo.list()).tasks.length,0);assert.equal((await repo.list(true)).tasks[0].id,task.id);
 await fs.writeFile(path.join(repo.folder,'tasks',task.filename),'unrelated content');await repo.restore(task.id);assert.equal((await repo.list()).tasks[0].id,task.id);assert.equal(await fs.readFile(path.join(repo.folder,'tasks',task.filename),'utf8'),'unrelated content');
});
test('invalid files and duplicate IDs surface without hiding valid tasks',async t=>{
 const repo=await fixture(t),task=await repo.create({title:'Valid'});await fs.writeFile(path.join(repo.folder,'tasks','plain.md'),'# ordinary file');assert.equal((await repo.list()).tasks.length,1);assert.equal((await repo.list()).issues.length,1);
 await fs.copyFile(path.join(repo.folder,'tasks',task.filename),path.join(repo.folder,'tasks','duplicate.md'));await assert.rejects(repo.update(task.id,{status:'done'},task.revision),/duplicate/i);
});
test('body-only save preserves front matter bytes; failed writes preserve original',async t=>{
 const repo=await fixture(t);let task=await repo.create({title:'Precise'});const before=await fs.readFile(path.join(repo.folder,'tasks',task.filename),'utf8');task=await repo.update(task.id,{body:'new body'},task.revision);assert.equal((await fs.readFile(path.join(repo.folder,'tasks',task.filename),'utf8')).split('---\n')[1],before.split('---\n')[1]);
 await assert.rejects(repo.update(task.id,{title:''},task.revision));assert.equal((await repo.list()).tasks[0].title,'Precise');
});
test('date validation treats valid leap days as calendar dates',()=>{assert.equal(validDate('2028-02-29'),true);assert.equal(validDate('2026-02-29'),false);assert.equal(validDate('2026-11-06T00:00:00Z'),false);});
test('failed atomic replacement leaves the original intact and removes its temporary file',async t=>{
 const repo=await fixture(t),task=await repo.create({title:'Write failure',body:'original'});const originalRename=fs.rename;
 fs.rename=async()=>{throw Object.assign(Error('Simulated disk write failure'),{code:'EIO'});};
 try{await assert.rejects(repo.update(task.id,{body:'new draft'},task.revision),/Simulated disk/);}finally{fs.rename=originalRename;}
 assert.equal((await repo.list()).tasks[0].body,'original');assert.equal((await fs.readdir(path.join(repo.folder,'tasks'))).filter(x=>x.endsWith('.tmp')).length,0);
});
