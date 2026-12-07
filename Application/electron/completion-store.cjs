const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
async function read(file){try{return await fs.readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')return null;throw error;}}
async function durable(file,content){
 let handle,complete=false;
 try{handle=await fs.open(file,'wx');await handle.writeFile(content,'utf8');await handle.sync();complete=true;}
 finally{if(handle){await handle.close();if(!complete)await fs.unlink(file).catch(()=>{});}}
}
async function replace(file,content){
 const temp=file+'.'+crypto.randomUUID()+'.tmp';
 try{await durable(temp,content);await fs.rename(temp,file);}finally{await fs.unlink(temp).catch(()=>{});}
}
async function publish(file,content){
 const temp=file+'.'+crypto.randomUUID()+'.tmp';
 // Publish a fully written file without ever replacing an existing task.
 try{await durable(temp,content);await fs.link(temp,file);}finally{await fs.unlink(temp).catch(()=>{});}
}
function safeName(name){return typeof name==='string'&&name.endsWith('.md')&&!/[<>:"/\\|?*\x00-\x1f]/.test(name)&&path.basename(name)===name;}
class CompletionStore{
 constructor(folder,parse){this.folder=folder;this.directory=path.join(folder,'.dashboard/transactions');this.parse=parse;}
 validate(record){
  if(record?.schema_version!==1||!['prepared','committed'].includes(record.phase)||!safeName(record.parent?.filename)||!safeName(record.child?.filename)||record.parent.filename===record.child.filename||typeof record.parent.before!=='string'||typeof record.parent.after!=='string'||typeof record.child.raw!=='string')throw Error('Invalid recurring-task recovery record.');
  const before=this.parse(record.parent.before,record.parent.filename),after=this.parse(record.parent.after,record.parent.filename),child=this.parse(record.child.raw,record.child.filename);
  if(before.id!==after.id||after.id===child.id||after.status!=='done'||!after.recurrence||!child.recurrence||after.recurrence_next_id!==child.id||child.recurrence_previous_id!==after.id||after.recurrence.series_id!==child.recurrence.series_id)throw Error('Invalid recurring-task recovery links.');
  return {parent:path.join(this.folder,'tasks',record.parent.filename),child:path.join(this.folder,'tasks',record.child.filename),parentId:after.id,childId:child.id};
 }
 async finish(record,journal){
  // Once both documents have been committed, a leftover journal must never
  // recreate a successor that the user subsequently deleted.
  try{await replace(journal,JSON.stringify({...record,phase:'committed'},null,2));}catch{}
  await fs.unlink(journal).catch(()=>{});
 }
 async commit(parent,child){
  const record={schema_version:1,phase:'prepared',parent,child},files=this.validate(record),journal=path.join(this.directory,crypto.randomUUID()+'.json');
  if(await read(files.parent)!==parent.before)throw Object.assign(Error('The file changed while completing the task. Your draft is still available.'),{code:'CONFLICT'});
  if(await read(files.child)!==null)throw Error('The next task filename is already in use. Retry completion.');
  await durable(journal,JSON.stringify(record,null,2));
  try{
   if(await read(files.parent)!==parent.before)throw Object.assign(Error('The file changed while completing the task.'),{code:'CONFLICT'});
   await replace(files.parent,parent.after);
   await publish(files.child,child.raw);
  }catch(error){
   try{
    const current=await read(files.parent),successor=await read(files.child);
    if(successor===child.raw){throw Error('Completion recovery is pending.');}
    if(current===parent.after)await replace(files.parent,parent.before);
    else if(current!==parent.before)throw Error('An external edit needs review.');
    await fs.unlink(journal);
   }catch{error.message+=' Recovery is pending in .dashboard/transactions; your documents and attempted save are preserved.';}
   throw error;
  }
  await this.finish(record,journal);
 }
 async recover(){
  for(const entry of await fs.readdir(this.directory,{withFileTypes:true})){
   if(!entry.isFile()||!entry.name.endsWith('.json'))continue;
   const journal=path.join(this.directory,entry.name);
   try{
    const record=JSON.parse(await fs.readFile(journal,'utf8')),files=this.validate(record);
    if(record.phase==='committed'){await fs.unlink(journal).catch(()=>{});continue;}
    const parent=await read(files.parent),child=await read(files.child);
    let linked=false;
    if(parent!==null&&child!==null){try{linked=this.parse(parent,record.parent.filename).recurrence_next_id===files.childId&&this.parse(child,record.child.filename).recurrence_previous_id===files.parentId;}catch{}}
    if(linked){await this.finish(record,journal);continue;}
    if(parent!==record.parent.before&&parent!==record.parent.after)throw Error('The original task was edited or removed outside the app.');
    if(child!==null&&hash(child)!==hash(record.child.raw))throw Error('The next task filename contains a different document.');
    if(child===null)await publish(files.child,record.child.raw);
    if(parent===record.parent.before){
     if(await read(files.parent)!==parent)throw Error('The original task changed during recovery.');
     await replace(files.parent,record.parent.after);
    }
    await this.finish(record,journal);
   }catch(error){throw Error(`Recurring-task recovery needs review (${entry.name}): ${error.message} Files and the recovery record were left in place.`);}
  }
 }
}
module.exports={CompletionStore};
