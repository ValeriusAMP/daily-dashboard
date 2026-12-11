const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const YAML = require('yaml');
const {CompletionStore}=require('./completion-store.cjs');
const statuses = ['todo', 'doing', 'done'], priorities = ['high', 'medium', 'low'];
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
function parse(raw, filename) {
  const match = raw.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw Error('No task front matter');
  const doc = YAML.parseDocument(match[1]);
  if (doc.errors.length) throw Error(doc.errors[0].message);
  const meta = doc.toJS();
  if (!meta || meta.schema_version !== 1 || typeof meta.id !== 'string' || !meta.id || typeof meta.title !== 'string' || !meta.title.trim() || !statuses.includes(meta.status) || !priorities.includes(meta.priority) || !Number.isFinite(meta.order) || typeof meta.archived !== 'boolean') throw Error('Incomplete or invalid task properties');
  if (meta.due && !validDate(meta.due)) throw Error('Invalid deadline');
  if(meta.group_id!==undefined&&typeof meta.group_id!=='string')throw Error('Invalid group identity');
  if(meta.group_name!==undefined&&(typeof meta.group_name!=='string'||meta.group_name.length>80))throw Error('Invalid group name');
  if(meta.recurrence!==undefined){
    const r=meta.recurrence;
    if(!r||r.frequency!=='weekly'||!Array.isArray(r.weekdays)||!r.weekdays.length||r.weekdays.some(d=>!Number.isInteger(d)||d<0||d>6)||typeof r.template!=='string'||typeof r.series_id!=='string'||!r.series_id)throw Error('Invalid weekly repeat settings');
  }
  for(const key of ['recurrence_next_id','recurrence_previous_id'])if(meta[key]!==undefined&&(typeof meta[key]!=='string'||!meta[key]))throw Error('Invalid recurrence link');
  return { ...meta, body: raw.slice(match[0].length), revision: hash(raw), filename, _doc: doc, _raw: raw, _prefix: match[0] };
}
function validDate(date) { return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date; }
function publicTask(t) { const { _doc, _raw, _prefix, ...result } = t; return result; }
const transientRead=e=>['EBUSY','EAGAIN','EPERM','EACCES'].includes(e.code);
const temporarilyUnavailable=()=>Object.assign(Error('A task file is temporarily unavailable. Your draft is still open; retry when it becomes available.'),{code:'EBUSY'});
async function readListedTask(file){
  try{return await fs.readFile(file,'utf8');}
  catch(error){if(error.code==='ENOENT')throw temporarilyUnavailable();throw error;}
}
async function retryRead(operation){
  for(let attempt=0;;attempt++)try{return await operation();}catch(error){
    if(!transientRead(error)||attempt>=2)throw error;
    await new Promise(resolve=>setTimeout(resolve,40*(attempt+1)));
  }
}
function withoutDeletedGroup(task,deletedIds){
  if(!deletedIds.has(task.group_id))return task;
  const {group_id,group_name,...ungrouped}=task;
  return ungrouped;
}
async function atomic(file, content) {
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  try { await fs.writeFile(temp, content, { flag: 'wx' }); await fs.rename(temp, file); }
  finally { await fs.unlink(temp).catch(() => {}); }
}
class Repository {
  constructor(folder,{now=()=>new Date()}={}) { this.folder = folder; this.queue = Promise.resolve();this.now=now;this.completions=new CompletionStore(folder,parse); }
  async init() { for (const dir of ['tasks', '.dashboard/trash', '.dashboard/conflicts', '.dashboard/transactions']) await fs.mkdir(path.join(this.folder, dir), { recursive: true }); await this.completions.recover();return this; }
  run(fn) { const next = this.queue.then(async()=>{await this.completions.recover();return fn();}); this.queue = next.catch(() => {}); return next; }
  list(trash=false){return this.run(()=>this._list(trash));}
  async _list(trash = false) {
    const dir = path.join(this.folder, trash ? '.dashboard/trash' : 'tasks');
    const tasks = [], issues = [], unavailableFiles = [], ids = new Set();
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
      try {
        const task = parse(await fs.readFile(path.join(dir, entry.name), 'utf8'), entry.name);
        if (ids.has(task.id)) { issues.push(`${entry.name}: Duplicate task ID`); continue; }
        ids.add(task.id); tasks.push(publicTask(task));
      } catch (e) {
        if (transientRead(e)||e.code==='ENOENT') unavailableFiles.push(entry.name);
        issues.push(`${entry.name}: ${e.message}`);
      }
    }
    const registry=await this._readGroupRegistry(),groups=registry.groups,known=new Set(groups.map(g=>g.id));
    for(const task of tasks)if(task.group_id&&!registry.deletedIds.has(task.group_id)&&!known.has(task.group_id)){groups.push({id:task.group_id,name:task.group_name||('Recovered group '+task.group_id.slice(0,8))});known.add(task.group_id);}
    return { tasks:tasks.map(raw=>{const task=withoutDeletedGroup(raw,registry.deletedIds);return task.group_id?{...task,group_name:groups.find(g=>g.id===task.group_id).name}:task;}), groups, issues, unavailableFiles, folder: this.folder };
  }
  async _find(id, trash = false) {
    const listing = await this._list(trash);
    if (listing.issues.some(x => x.includes('Duplicate task ID'))) throw Error('Resolve duplicate task IDs before changing documents.');
    const task = listing.tasks.find(t => t.id === id);
    if (!task&&listing.unavailableFiles.length)throw temporarilyUnavailable();
    if (!task) throw Error('This task was removed outside the app. Your draft is still available.');
    const file = path.join(this.folder, trash ? '.dashboard/trash' : 'tasks', task.filename);
    return { task: parse(await readListedTask(file), task.filename), file };
  }
  async _readGroupRegistry(){
    let data;
    try{data=JSON.parse(await retryRead(()=>fs.readFile(path.join(this.folder,'.dashboard/groups.json'),'utf8')));}
    catch(e){if(e.code==='ENOENT')return {groups:[],deletedIds:new Set()};if(transientRead(e))throw e;throw Error('Group definitions need review: '+e.message);}
    if(data.schema_version!==1||!Array.isArray(data.groups))throw Error('Invalid group definitions. The file was left unchanged.');
    const ids=new Set(),names=new Set();
    for(const group of data.groups){if(typeof group.id!=='string'||!group.id||typeof group.name!=='string'||!group.name.trim()||group.name.length>80||ids.has(group.id)||names.has(group.name.toLocaleLowerCase()))throw Error('Invalid or duplicate group definitions. The file was left unchanged.');ids.add(group.id);names.add(group.name.toLocaleLowerCase());}
    const deleted=data.deleted_ids===undefined?[]:data.deleted_ids;
    if(!Array.isArray(deleted)||deleted.some(id=>typeof id!=='string'||!id||ids.has(id))||new Set(deleted).size!==deleted.length)throw Error('Invalid deleted group definitions. The file was left unchanged.');
    return {groups:data.groups,deletedIds:new Set(deleted)};
  }
  _writeGroupRegistry(groups,deletedIds){return atomic(path.join(this.folder,'.dashboard/groups.json'),JSON.stringify({schema_version:1,groups,deleted_ids:[...deletedIds]},null,2));}
  createGroup(name){return this.run(async()=>{
    const {normalizeGroupName}=await import('./planning.mjs');name=normalizeGroupName(name);
    const {groups}=await this._list();if(groups.some(g=>g.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('A group with this name already exists.');
    const group={id:crypto.randomUUID(),name};await this._writeGroupRegistry([...groups,group],(await this._readGroupRegistry()).deletedIds);return group;
  });}
  async _groupDeletionListings(){
    const active=await this._list(),trash=await this._list(true);
    if(active.issues.length||trash.issues.length)throw Error('Resolve the workspace file issues before removing a group.');
    return [active,trash];
  }
  deleteGroup(id){return this.run(async()=>{
    if(typeof id!=='string'||!id)throw Error('Invalid group identity.');
    const [active,trash]=await this._groupDeletionListings();
    if(![...active.groups,...trash.groups].some(group=>group.id===id))throw Error('This group is no longer available.');
    const {groups,deletedIds}=await this._readGroupRegistry();
    // An explicit removal suppresses recovered membership without rewriting Markdown.
    deletedIds.add(id);
    await this._writeGroupRegistry(groups.filter(group=>group.id!==id),deletedIds);
    const result=await this._list();return {...result,trash:(await this._list(true)).tasks};
  });}

  create(input) { return this.run(async () => {
    const id = crypto.randomUUID(), title = input.title?.trim() || 'Untitled task';
    const meta = { schema_version: 1, id, title, status: statuses.includes(input.status) ? input.status : 'todo', priority: priorities.includes(input.priority) ? input.priority : 'medium', order: Date.now(), archived: false };
    if(input.due){if(!validDate(input.due))throw Error('Choose a valid deadline.');meta.due=input.due;}
    if(input.group_id){const {groups}=await this._list(),group=groups.find(g=>g.id===input.group_id);if(!group)throw Error('This group is no longer available.');meta.group_id=group.id;meta.group_name=group.name;}
    if(input.recurrence){const {updatePlannedTask}=await import('./planning.mjs');const normalized=updatePlannedTask([{...meta,body:input.body||'\n',revision:'create'}],id,{recurrence:input.recurrence},'create',{now:this.now(),newId:()=>crypto.randomUUID()});meta.recurrence=normalized.task.recurrence;}
    const filename = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'task'}--${id}.md`;
    const raw = `---\n${YAML.stringify(meta)}---\n${input.body || '\n'}`;
    await fs.writeFile(path.join(this.folder, 'tasks', filename), raw, { flag: 'wx' });
    return publicTask(parse(raw, filename));
  }); }
  update(id, patch, revision) { return this.run(async () => {
    let found;
    try { found = await retryRead(()=>this._find(id)); }
    catch (e) { if(transientRead(e))throw e; await this.keepConflict(id, patch); e.code = 'CONFLICT'; throw e; }
    const { task, file } = found;
    if (task.revision !== revision) { await this.keepConflict(id, patch); const e = Error('This file changed outside the app. Your draft has been preserved.'); e.code = 'CONFLICT'; throw e; }
    const {updatePlannedTask}=await import('./planning.mjs');
    const listing=await retryRead(async()=>{const result=await this._list();if(result.unavailableFiles.includes(task.filename))throw temporarilyUnavailable();return result;});
    const {deletedIds}=await this._readGroupRegistry();
    if(patch.group_id){if(!listing.groups.some(g=>g.id===patch.group_id))throw Error('This group is no longer available.');}
    let plan;try{plan=updatePlannedTask(listing.tasks,id,patch,revision,{now:this.now(),newId:()=>crypto.randomUUID()});}catch(e){if(e.code==='CONFLICT')await this.keepConflict(id,patch);throw e;}
    let changedMeta=false;
    const set=(key,value)=>{if(JSON.stringify(task[key])===JSON.stringify(value))return;changedMeta=true;if(value===undefined||value==='')task._doc.delete(key);else task._doc.set(key,value);};
    for(const key of ['title','status','priority','due'])if(patch[key]!==undefined)set(key,plan.task[key]||undefined);
    // False and zero are valid values, so set those without truthiness coercion.
    for(const key of ['archived','order'])if(patch[key]!==undefined)set(key,plan.task[key]);
    if(patch.group_id!==undefined&&(patch.group_id||!deletedIds.has(task.group_id))){set('group_id',patch.group_id||undefined);set('group_name',patch.group_id?listing.groups.find(g=>g.id===patch.group_id).name:undefined);}
    if(patch.recurrence!==undefined){
      if(!plan.task.recurrence)set('recurrence',undefined);
      else for(const key of ['frequency','weekdays','template','series_id'])if(JSON.stringify(task.recurrence?.[key])!==JSON.stringify(plan.task.recurrence[key])){changedMeta=true;task._doc.setIn(['recurrence',key],plan.task.recurrence[key]);}
    }
    if(plan.task.recurrence_next_id!==task.recurrence_next_id)set('recurrence_next_id',plan.task.recurrence_next_id);
    const prefix=changedMeta?'---\n'+task._doc.toString()+'---\n':task._prefix;
    const raw=prefix+(patch.body===undefined?task.body:patch.body);
    if(hash(await retryRead(()=>readListedTask(file)))!==revision){await this.keepConflict(id,patch);const e=Error('The file changed while saving. Your draft is preserved.');e.code='CONFLICT';throw e;}
    let nextTask=null;
    if(plan.created){
      const {body,revision:ignored,...metadata}=plan.created;
      if(metadata.group_id)metadata.group_name=listing.groups.find(g=>g.id===metadata.group_id)?.name||task.group_name||'';
      const filename='recurring--'+metadata.id+'.md',nextRaw='---\n'+YAML.stringify(metadata)+'---\n'+body;
      try{await this.completions.commit({filename:task.filename,before:task._raw,after:raw},{filename,raw:nextRaw});}
      catch(e){if(e.code==='CONFLICT')await this.keepConflict(id,patch);throw e;}
      nextTask=publicTask(parse(nextRaw,filename));
    }else await atomic(file,raw);
    return {...withoutDeletedGroup(publicTask(parse(raw,task.filename)),deletedIds),...(nextTask?{next_occurrence:nextTask}:{})};
  }); }

  async keepConflict(id, patch) {
    const safeId = hash(String(id)).slice(0, 16);
    await fs.writeFile(path.join(this.folder, '.dashboard/conflicts', `${Date.now()}-${safeId}-${crypto.randomUUID()}.json`), JSON.stringify({ id, patch, preservedAt: new Date().toISOString() }, null, 2));
  }
  remove(id, revision) { return this.run(async () => {
    const { task, file } = await this._find(id);
    if (task.revision !== revision) throw Error('The file changed. Reload it before deleting.');
    await fs.rename(file, path.join(this.folder, '.dashboard/trash', `${crypto.randomUUID()}--${task.filename}`));
    return true;
  }); }
  restore(id) { return this.run(async () => {
    const { task, file } = await this._find(id, true);
    if ((await this._list()).tasks.some(t => t.id === id)) throw Error('A task with this ID already exists.');
    const target = path.join(this.folder, 'tasks', `restored--${crypto.randomUUID()}.md`);
    await fs.copyFile(file, target, require('node:fs').constants.COPYFILE_EXCL); await fs.unlink(file); return true;
  }); }
  exportArchive(destination) { return this.run(async () => {
    const { archiveDocument } = await import('./archive-format.mjs');
    const target = path.resolve(destination);
    const relative = path.relative(this.folder, target).split(path.sep);
    if (path.extname(target).toLowerCase() !== '.json') throw Error('Choose a JSON file for the archive export.');
    if (['tasks', '.dashboard'].includes(relative[0].toLowerCase())) throw Error('Save the export outside the task and application settings folders.');
    const listing = await this._list();
    if (listing.issues.length) throw Error('Resolve the reported file issues before exporting the archive.');
    const archived = listing.tasks.filter(t => t.archived);
    if (!archived.length) return { exportedCount: 0, clearedCount: 0 };
    const snapshot = [];
    for (const item of archived) {
      const file = path.join(this.folder, 'tasks', item.filename);
      const raw = await fs.readFile(file, 'utf8');
      if (hash(raw) !== item.revision) throw Error('An archived task changed. Please retry the export.');
      snapshot.push({ file, task: { ...publicTask(parse(raw, item.filename)), markdown: raw } });
    }
    const content = JSON.stringify(archiveDocument(snapshot.map(s => s.task), 'desktop-markdown'), null, 2) + '\n';
    const temp = target + '.' + crypto.randomUUID() + '.tmp';
    let handle;
    try {
      handle = await fs.open(temp, 'wx');
      await handle.writeFile(content, 'utf8'); await handle.sync(); await handle.close(); handle = null;
      await fs.rename(temp, target);
      if (await fs.readFile(target, 'utf8') !== content) throw Error('The saved JSON could not be verified. The archive is unchanged.');
    } finally { if (handle) await handle.close().catch(() => {}); await fs.unlink(temp).catch(() => {}); }
    // Only the exact, verified snapshot may leave the archive after a successful save.
    let clearedCount = 0;
    for (const item of snapshot) {
      try {
        if (hash(await fs.readFile(item.file, 'utf8')) !== item.task.revision) continue;
        await fs.rename(item.file, path.join(this.folder, '.dashboard/trash', `${crypto.randomUUID()}--${item.task.filename}`));
        clearedCount++;
      } catch { /* Changed/unavailable files remain for a later export. The JSON is still valid. */ }
    }
    return { path: target, exportedCount: snapshot.length, clearedCount, retainedCount: snapshot.length - clearedCount };
  }); }
  settings(patch){return this.run(()=>this._settings(patch));}
  async _settings(patch) {
    const file = path.join(this.folder, '.dashboard/settings.json');
    let value = {}; try { value = JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
    if (patch) { value = { ...value, ...patch }; await atomic(file, JSON.stringify(value, null, 2)); }
    return value;
  }
}
module.exports = { Repository, parse, validDate };
