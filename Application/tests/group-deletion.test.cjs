const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {Repository}=require('../electron/repository.cjs');

async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'dashboard-delete-group-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const repo=await new Repository(dir).init(),group=await repo.createGroup('To remove');
 const add=title=>repo.create({title,body:'Body to keep\n',group_id:group.id});
 return {dir,repo,group,add};
}

test('deleting a group clears membership from active, archived, and Recovery tasks',async t=>{
 const {dir,repo,group,add}=await fixture(t);
 const active=await add('Active'),archived=await add('Archived'),removed=await add('Recovery');
 await repo.update(archived.id,{archived:true},archived.revision);
 await repo.remove(removed.id,removed.revision);
 const file=path.join(dir,'tasks',active.filename);
 await fs.writeFile(file,(await fs.readFile(file,'utf8')).replace('schema_version: 1','schema_version: 1\ncustom: keep # and its comment'));
 await repo.deleteGroup(group.id);
 const reopened=await new Repository(dir).init();
 await reopened.restore(removed.id);
 const result=await reopened.list();
 assert.deepEqual(result.groups,[]);assert.equal(result.tasks.length,3);
 assert.equal(result.tasks.find(x=>x.id===archived.id).archived,true);
 for(const task of result.tasks){assert.equal(task.group_id,undefined);assert.equal(task.group_name,undefined);assert.equal(task.body,'Body to keep\n');}
 assert.match(await fs.readFile(file,'utf8'),/custom: keep # and its comment/);
});

test('a failed group registry write leaves group membership unchanged',async t=>{
 const {dir,repo,group,add}=await fixture(t);
 await add('One');await add('Two');
 const rename=fs.rename;
 fs.rename=async(from,to)=>{if(to===path.join(dir,'.dashboard','groups.json'))throw Error('Injected replacement failure');return rename(from,to);};
 try{await assert.rejects(repo.deleteGroup(group.id),/Injected replacement failure/);}finally{fs.rename=rename;}
 const reopened=await new Repository(dir).init(),result=await reopened.list();
 assert.deepEqual(result.groups,[group]);assert.equal(result.tasks.length,2);assert.ok(result.tasks.every(task=>task.group_id===group.id));
});

test('an unreadable Markdown document blocks deletion before any file changes',async t=>{
 const {dir,repo,group,add}=await fixture(t);
 const task=await add('Keep membership');
 await fs.writeFile(path.join(dir,'tasks','broken.md'),'not a valid task');
 await assert.rejects(repo.deleteGroup(group.id),/Resolve.*file/i);
 const result=await repo.list();assert.equal(result.tasks[0].id,task.id);assert.equal(result.tasks[0].group_id,group.id);
});

test('group deletion preserves a YAML alias and permits later body edits',async t=>{
 const {dir,repo,group,add}=await fixture(t),task=await add('Aliased task');
 const file=path.join(dir,'tasks',task.filename);
 const raw=(await fs.readFile(file,'utf8')).replace(`group_id: ${group.id}`,`group_id: &gid ${group.id}\ncustom: *gid`);
 await fs.writeFile(file,raw);
 await repo.deleteGroup(group.id);
 const reopened=await new Repository(dir).init(),current=(await reopened.list()).tasks[0];
 assert.equal(current.group_id,undefined);assert.equal(current.custom,group.id);
 assert.equal(await fs.readFile(file,'utf8'),raw);
 const saved=await reopened.update(task.id,{body:'New body',group_id:''},current.revision);
 assert.equal(saved.group_id,undefined);assert.equal(saved.body,'New body');
});

test('group deletion never replaces Markdown edited concurrently outside the app',async t=>{
 const {dir,repo,add}=await fixture(t),task=await add('Externally edited');
 const file=path.join(dir,'tasks',task.filename),registry=path.join(dir,'.dashboard','groups.json');
 const external=(await fs.readFile(file,'utf8')).replace('Body to keep','External edit');
 const rename=fs.rename;
 fs.rename=async(from,to)=>{if(to===file||to===registry)await fs.writeFile(file,external);return rename(from,to);};
 try{await repo.deleteGroup(task.group_id);}finally{fs.rename=rename;}
 const updated=(await repo.list()).tasks[0];
 assert.equal(updated.group_id,undefined);assert.equal(updated.body,'External edit\n');
 assert.equal(await fs.readFile(file,'utf8'),external);
});

test('a brief file read lock during a write preserves in-place autosave',async t=>{
 const {dir,repo,add}=await fixture(t),task=await add('Locked task');
 const file=path.join(dir,'tasks',task.filename),read=fs.readFile;let locked=true;
 fs.readFile=async(f,...args)=>{if(f===file&&locked){locked=false;throw Object.assign(Error('Temporary lock'),{code:'EBUSY'});}return read(f,...args);};
 let result;try{result=await repo.update(task.id,{body:'Save this'},task.revision);}finally{fs.readFile=read;}
 assert.equal(result.body,'Save this');
 assert.deepEqual(await fs.readdir(path.join(dir,'.dashboard','conflicts')),[]);
});

test('autosave retries when a task temporarily disappears between listing and reading',async t=>{
 const {dir,repo,add}=await fixture(t),task=await add('Replaced task');
 const file=path.join(dir,'tasks',task.filename),read=fs.readFile;let reads=0;
 fs.readFile=async(f,...args)=>{if(f===file&&++reads===2)throw Object.assign(Error('Task being replaced'),{code:'ENOENT'});return read(f,...args);};
 let result;try{result=await repo.update(task.id,{body:'Preserve this draft'},task.revision);}finally{fs.readFile=read;}
 assert.equal(result.body,'Preserve this draft');
 assert.deepEqual(await fs.readdir(path.join(dir,'.dashboard','conflicts')),[]);
});

test('a temporary group registry read lock does not create a task conflict',async t=>{
 const {dir,repo,add}=await fixture(t),task=await add('Registry lock');
 const file=path.join(dir,'.dashboard','groups.json'),read=fs.readFile;let locked=true;
 fs.readFile=async(f,...args)=>{if(f===file&&locked){locked=false;throw Object.assign(Error('Registry locked'),{code:'EBUSY'});}return read(f,...args);};
 let result;try{result=await repo.update(task.id,{body:'Preserve this edit'},task.revision);}finally{fs.readFile=read;}
 assert.equal(result.body,'Preserve this edit');
 assert.deepEqual(await fs.readdir(path.join(dir,'.dashboard','conflicts')),[]);
});
