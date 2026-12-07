const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {Repository}=require('../electron/repository.cjs');
async function fixture(t){
 const folder=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'vc-planning-'));
 t.after(()=>fs.rm(folder,{recursive:true,force:true}));
 const repo=await new Repository(folder,{now:()=>new Date('2026-11-09T12:00:00Z')}).init();
 const group=await repo.createGroup('Stakeholder Engagement');
 let task=await repo.create({title:'Weekly stakeholder review',priority:'high',group_id:group.id,body:'- [x] Review\n\nNotes from authority XX.\n'});
 task=await repo.update(task.id,{due:'2026-11-09',recurrence:{frequency:'weekly',weekdays:[1],template:'## Review\n\n- [x] Review\n  - [X] Prepare'}},task.revision);
 return {repo,group,task,file:path.join(folder,'tasks',task.filename),directory:path.join(folder,'.dashboard/transactions')};
}
async function crashRecord(t,phase='prepared'){
 const f=await fixture(t),before=await fs.readFile(f.file,'utf8');
 const result=await f.repo.update(f.task.id,{status:'done',body:'New notes saved with completion.'},f.task.revision),child=result.next_occurrence;
 const childFile=path.join(f.repo.folder,'tasks',child.filename),after=await fs.readFile(f.file,'utf8'),raw=await fs.readFile(childFile,'utf8');
 return {...f,result,child,childFile,record:{schema_version:1,phase,parent:{filename:f.task.filename,before,after},child:{filename:child.filename,raw}},journal:path.join(f.directory,'interrupted.json')};
}
test('groups persist when empty, are serialized in Markdown and survive archive/export/recovery',async t=>{
 const {repo,group,task,file}=await fixture(t);await repo.createGroup('Empty group');
 await assert.rejects(repo.createGroup('  stakeholder engagement  '),/already exists/);
 assert.match(await fs.readFile(file,'utf8'),/group_name: Stakeholder Engagement/);
 await repo.update(task.id,{archived:true},task.revision);const destination=path.join(repo.folder,'archive.json');await repo.exportArchive(destination);
 const restarted=await new Repository(repo.folder).init();assert.equal((await restarted.list()).groups.length,2);assert.equal((await restarted.list()).tasks.length,0);
 const json=JSON.parse(await fs.readFile(destination,'utf8'));assert.equal(json.tasks[0].group_id,group.id);assert.equal(json.tasks[0].group_name,group.name);assert.equal(json.tasks[0].recurrence.frequency,'weekly');
 await restarted.restore(task.id);assert.equal((await restarted.list()).tasks[0].group_id,group.id);
});
test('recurrence completion writes two readable linked Markdown files and restart never duplicates them',async t=>{
 const {repo,task,file,directory}=await fixture(t),finished=await repo.update(task.id,{status:'done'},task.revision);
 const next=finished.next_occurrence;assert.ok(next);assert.equal(next.due,'2026-11-16');assert.equal(next.status,'todo');assert.equal(next.group_name,'Stakeholder Engagement');assert.equal(next.priority,'high');assert.equal(next.body,'## Review\n\n- [ ] Review\n  - [ ] Prepare');
 assert.equal(finished.body,task.body);assert.equal(finished.recurrence_next_id,next.id);assert.equal(next.recurrence_previous_id,task.id);assert.match(await fs.readFile(file,'utf8'),/recurrence_next_id:/);
 assert.equal((await fs.readdir(directory)).filter(n=>n.endsWith('.json')).length,0);
 const restarted=await new Repository(repo.folder).init();let old=(await restarted.list()).tasks.find(t=>t.id===task.id);old=await restarted.update(old.id,{status:'doing'},old.revision);await restarted.update(old.id,{status:'done'},old.revision);assert.equal((await restarted.list()).tasks.length,2);
});
test('unknown YAML and recurrence comments survive body, group and completion updates',async t=>{
 const {repo,task,file}=await fixture(t);let raw=(await fs.readFile(file,'utf8')).replace('schema_version: 1','schema_version: 1 # retain\ncustom_owner: Example').replace('frequency: weekly','frequency: weekly # repeat comment\n  custom_repeat: keep');await fs.writeFile(file,raw);
 let current=(await repo.list()).tasks[0];current=await repo.update(current.id,{body:'New notes',group_id:current.group_id,recurrence:current.recurrence},current.revision);
 assert.equal((await fs.readFile(file,'utf8')).slice(0,raw.indexOf('---\n',4)+4),raw.slice(0,raw.indexOf('---\n',4)+4));
 await repo.update(task.id,{status:'done'},current.revision);raw=await fs.readFile(file,'utf8');assert.match(raw,/# retain/);assert.match(raw,/# repeat comment/);assert.match(raw,/custom_repeat: keep/);assert.match(raw,/custom_owner: Example/);
});
test('simultaneous completion requests and reads cannot expose half a completion',async t=>{
 const {repo,task}=await fixture(t);
 const results=await Promise.allSettled([repo.update(task.id,{status:'done'},task.revision),repo.update(task.id,{status:'done'},task.revision),repo.list()]);
 assert.equal(results[0].status,'fulfilled');assert.equal(results[1].status,'rejected');assert.equal(results[1].reason.code,'CONFLICT');assert.equal(results[2].value.tasks.length,2);
});
test('a failed next-file publish restores the original and a retry creates exactly one successor',async t=>{
 const {repo,task,file,directory}=await fixture(t),before=await fs.readFile(file,'utf8'),link=fs.link;
 fs.link=async()=>{throw Error('Simulated next-file failure');};
 try{await assert.rejects(repo.update(task.id,{status:'done'},task.revision),/next-file failure/);}finally{fs.link=link;}
 assert.equal(await fs.readFile(file,'utf8'),before);assert.equal((await repo.list()).tasks.length,1);assert.equal((await fs.readdir(directory)).length,0);
 await repo.update(task.id,{status:'done'},task.revision);assert.equal((await repo.list()).tasks.length,2);
});
test('a parent write failure leaves both task state and group definitions unchanged',async t=>{
 const {repo,task,file,directory}=await fixture(t),before=await fs.readFile(file,'utf8'),rename=fs.rename;
 fs.rename=async(...args)=>{if(args[1]===file)throw Error('Parent is locked');return rename(...args);};
 try{await assert.rejects(repo.update(task.id,{status:'done'},task.revision),/Parent is locked/);}finally{fs.rename=rename;}
 assert.equal(await fs.readFile(file,'utf8'),before);assert.equal((await repo.list()).tasks.length,1);assert.equal((await fs.readdir(directory)).length,0);
});
test('an interrupted initial journal write is cleaned up without touching either document',async t=>{
 const {repo,task,file,directory}=await fixture(t),before=await fs.readFile(file,'utf8'),open=fs.open;
 fs.open=async(...args)=>{const handle=await open(...args);if(String(args[0]).startsWith(directory+path.sep)&&String(args[0]).endsWith('.json'))return {writeFile:async()=>{await handle.writeFile('{partial');throw Error('Journal disk full');},sync:()=>handle.sync(),close:()=>handle.close()};return handle;};
 try{await assert.rejects(repo.update(task.id,{status:'done'},task.revision),/Journal disk full/);}finally{fs.open=open;}
 assert.equal(await fs.readFile(file,'utf8'),before);assert.equal((await fs.readdir(directory)).length,0);assert.equal((await repo.list()).tasks.length,1);
});
test('failed rollback retains a journal and restart finishes the exact attempted save',async t=>{
 const {repo,task,file,directory}=await fixture(t),link=fs.link,rename=fs.rename;let parentWrites=0;
 fs.link=async()=>{throw Error('Publish failed');};fs.rename=async(...args)=>{if(args[1]===file&&++parentWrites===2)throw Error('Rollback failed');return rename(...args);};
 try{await assert.rejects(repo.update(task.id,{status:'done',body:'New notes in attempted save'},task.revision),/Recovery is pending/);}finally{fs.link=link;fs.rename=rename;}
 assert.equal((await fs.readdir(directory)).filter(n=>n.endsWith('.json')).length,1);
 const restarted=await new Repository(repo.folder).init(),tasks=(await restarted.list()).tasks;assert.equal(tasks.length,2);assert.equal(tasks.find(t=>t.id===task.id).body,'New notes in attempted save');assert.equal((await fs.readdir(directory)).length,0);
});
test('restart recovers crashes before/after either document write without changing the intended deadline',async t=>{
 for(const state of ['neither','parent','child','both'])await t.test(state,async t=>{
  const f=await crashRecord(t);if(state==='neither'||state==='child')await fs.writeFile(f.file,f.record.parent.before);if(state==='neither'||state==='parent')await fs.unlink(f.childFile);await fs.writeFile(f.journal,JSON.stringify(f.record));
  const restarted=await new Repository(f.repo.folder).init(),tasks=(await restarted.list()).tasks;assert.equal(tasks.length,2);assert.equal(tasks.find(t=>t.id===f.task.id).body,'New notes saved with completion.');assert.equal(tasks.find(t=>t.id===f.child.id).due,'2026-11-16');assert.equal((await fs.readdir(f.directory)).length,0);
 });
});
test('external edits and unsafe recovery paths block recovery without overwriting any document',async t=>{
 const f=await crashRecord(t);await fs.writeFile(f.file,f.record.parent.before+'\nExternal note');await fs.unlink(f.childFile);await fs.writeFile(f.journal,JSON.stringify(f.record));
 await assert.rejects(new Repository(f.repo.folder).init(),/needs review/);assert.match(await fs.readFile(f.file,'utf8'),/External note/);await assert.rejects(fs.access(f.childFile));await fs.access(f.journal);
 f.record.child.filename='../outside.md';await fs.writeFile(f.journal,JSON.stringify(f.record));await assert.rejects(new Repository(f.repo.folder).init(),/Invalid/);await assert.rejects(fs.access(path.join(f.repo.folder,'outside.md')));
});
test('committed cleanup records never resurrect a subsequently deleted successor',async t=>{
 const f=await crashRecord(t,'committed');await fs.unlink(f.childFile);await fs.writeFile(f.journal,JSON.stringify(f.record));const restarted=await new Repository(f.repo.folder).init();assert.equal((await restarted.list()).tasks.length,1);await assert.rejects(fs.access(f.childFile));
});
test('recovery accepts linked externally edited notes without replacing their content',async t=>{
 const f=await crashRecord(t);await fs.appendFile(f.file,'\nLater parent notes');await fs.appendFile(f.childFile,'\nNext-week notes');await fs.writeFile(f.journal,JSON.stringify(f.record));await new Repository(f.repo.folder).init();assert.match(await fs.readFile(f.file,'utf8'),/Later parent notes/);assert.match(await fs.readFile(f.childFile,'utf8'),/Next-week notes/);
});
test('malformed group definitions are reported and never silently reset',async t=>{
 const {repo}=await fixture(t),file=path.join(repo.folder,'.dashboard/groups.json');await fs.writeFile(file,'{broken');await assert.rejects(repo.createGroup('Another'),/need review/);assert.equal(await fs.readFile(file,'utf8'),'{broken');
});
