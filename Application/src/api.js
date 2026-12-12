import {archiveDocument,archiveFilename} from '../electron/archive-format.mjs';
import {updatePlannedTask,normalizeGroupName,validDate} from './planning.mjs';
const seed = [
  ['Shape the first version', 'todo', 'high', '## A workspace that feels like yours\n\nA quiet place to turn ideas into **finished work**.\n\n- [ ] Review the board layout\n- [ ] Try moving a card\n- [ ] Open a task and write\n  - [ ] Try a nested checklist\n\n> Keep the next step clear.\n', '2026-11-06'],
  ['AI Projects', 'doing', 'high', '## From ideas to useful apps\n\n- [ ] Refine the Daily Dashboard\n- [ ] Review the Chinese learning workflow\n\n## Notes\n\nUse this document for a whole project, or just a single next action.\n'],
  ['Collect design references', 'done', 'high', 'The visual direction is ready.\n'],
  ['Plan the weekly review', 'todo', 'medium', '## Review\n\n1. Read the active tasks\n2. Pick a next action\n3. Archive completed work\n'],
  ['A little room to think', 'doing', 'medium', '## Working notes\n\nWrite freely. Your notes stay in Markdown.\n\n| Idea | Next step |\n| --- | --- |\n| Better daily focus | Keep the board simple |\n\n```js\nconst nextStep = "make something useful";\n```\n'],
  ['Set up a task folder', 'done', 'medium', 'Your files belong to you.\n'],
  ['Reading & inspiration', 'todo', 'low', 'Save a few [interesting links](https://example.com) and come back to them.\n']
].map(([title,status,priority,body,due],i)=>({id:`demo-${i}`,title,status,priority,body,due,order:i*1000,archived:false,revision:'0'}));
export const isDesktop = !!window.dashboard;
export const scrollPreview=!isDesktop&&import.meta.env.MODE==='tablet'&&new URLSearchParams(location.search).has('scroll-test');
const taskKey=scrollPreview?'vc-scroll-preview-tasks':'vc-demo-tasks';
const denseSeed=()=>['high','medium','low'].flatMap(priority=>['todo','doing','done'].flatMap(status=>Array.from({length:24},(_,order)=>({id:`scroll-${priority}-${status}-${order}`,title:`Scroll test · ${priority} ${status} ${order+1}`,priority,status,order,archived:false,revision:'0',body:'Synthetic scroll test task.'}))));
const reviewPreview=!isDesktop&&new URLSearchParams(location.search).get('demo-updates')==='1';
const reviewGroup={id:'preview-review',name:'Sample group'};
let demo = JSON.parse(localStorage.getItem(taskKey) || 'null') || (scrollPreview?denseSeed():reviewPreview?seed.map((t,i)=>i===0?{...t,group_id:reviewGroup.id}:t):seed);
export const supportsPlanning = true;
const settingsKey=scrollPreview?'vc-scroll-preview-settings':'vc-demo-settings';
const alertsKey=scrollPreview?'vc-scroll-preview-alerts':'vc-demo-alerts';
const readSettings=()=>JSON.parse(localStorage.getItem(settingsKey)||'null')||(reviewPreview&&!scrollPreview?{groups:[reviewGroup]}:{});
const readGroups=()=>readSettings().groups||[];
const readTasks=()=>JSON.parse(localStorage.getItem(taskKey)||'null')||demo;
const publicTask=(task,groups=readGroups())=>({...structuredClone(task),...(task.group_id?{group_name:groups.find(g=>g.id===task.group_id)?.name||''}:{})});
function commitTasks(next){localStorage.setItem(taskKey,JSON.stringify(next));demo=next;}
function validateGroup(id){if(id&&!readGroups().some(g=>g.id===id))throw Error('This group is no longer available.');}
let exportingDemo=false;
async function exportDemoArchive(){
  if(exportingDemo)throw Error('An archive export is already in progress.');
  exportingDemo=true;
  try{
    const snapshot=readTasks().filter(t=>t.archived&&!t.deleted).map(t=>publicTask(t));
    if(!snapshot.length)return {exportedCount:0,clearedCount:0};
    if(!window.showSaveFilePicker)throw Error('Use the desktop app, or open this preview in Edge or Chrome, to save and verify a JSON export.');
    const handle=await window.showSaveFilePicker({suggestedName:archiveFilename(),types:[{description:'JSON archive',accept:{'application/json':['.json']}}]});
    const content=JSON.stringify(archiveDocument(snapshot,'browser-preview'),null,2)+'\n';
    const stream=await handle.createWritable();
    try{await stream.write(content);await stream.close();}
    catch(e){await stream.abort().catch(()=>{});throw e;}
    if(await (await handle.getFile()).text()!==content)throw Error('The saved JSON could not be verified. The archive is unchanged.');
    const revisions=new Map(snapshot.map(t=>[t.id,t.revision]));
    let clearedCount=0;
    const next=readTasks().map(t=>{
      if(t.archived&&!t.deleted&&revisions.has(t.id)&&revisions.get(t.id)===t.revision){clearedCount++;return {...t,deleted:true};}
      return t;
    });
    try{commitTasks(next);}
    catch{return {path:handle.name,exportedCount:snapshot.length,clearedCount:0,retainedCount:snapshot.length,warning:'JSON saved. Browser storage could not be updated, so the archive was kept.'};}
    return {path:handle.name,exportedCount:snapshot.length,clearedCount,retainedCount:snapshot.length-clearedCount};
  }catch(e){if(e.name==='AbortError')return null;throw e;}
  finally{exportingDemo=false;}
}
export async function call(action, ...args) {
  if (isDesktop) { const result = await window.dashboard.call(action, ...args); if (result.error) throw Object.assign(Error(result.error), {code:result.code}); return result.value; }
  if(action==='exportArchive')return exportDemoArchive();
  if(action==='listAlerts')return JSON.parse(localStorage.getItem(alertsKey)||'[]');
  if(action==='saveAlerts'){
    localStorage.setItem(alertsKey, JSON.stringify(args[0]));return args[0];
  }
  if(action==='list'||action==='choose'){
    const groups=readGroups();return {tasks:readTasks().filter(t=>!!t.deleted===!!args[0]).map(t=>publicTask(t,groups)),groups,issues:[],folder:'Design preview'};
  }
  if(action==='create'){
    const input=args[0]||{};validateGroup(input.group_id);
    if(input.due&&!validDate(input.due))throw Error('Choose a valid deadline.');
    const task={schema_version:1,id:crypto.randomUUID(),title:input.title?.trim()||'Untitled task',status:input.status||'todo',priority:input.priority||'medium',body:input.body??'\n',group_id:input.group_id||'',order:Date.now(),archived:false,revision:crypto.randomUUID(),...(input.due?{due:input.due}:{})};
    commitTasks([...readTasks(),task]);return publicTask(task);
  }
  if(action==='update'){
    if(args[1].group_id!==undefined)validateGroup(args[1].group_id);
    const result=updatePlannedTask(readTasks(),...args);
    // One storage write contains both the completed occurrence and its successor.
    // If it fails, neither the in-memory model nor the board may advance.
    commitTasks(result.tasks);
    return {...publicTask(result.task),...(result.created?{next_occurrence:publicTask(result.created)}:{})};
  }
  if(action==='createGroup'){
    const name=normalizeGroupName(args[0]),settings=readSettings(),groups=settings.groups||[];
    if(groups.some(g=>g.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('A group with this name already exists.');
    const group={id:crypto.randomUUID(),name};localStorage.setItem(settingsKey,JSON.stringify({...settings,groups:[...groups,group]}));return group;
  }
  if(action==='deleteGroup'){
    const id=args[0],settings=readSettings(),groups=readGroups().filter(g=>g.id!==id);
    validateGroup(id);
    const next=readTasks().map(t=>{
      if(t.group_id!==id)return t;
      const {group_id,group_name,...ungrouped}=t;
      return {...ungrouped,revision:crypto.randomUUID()};
    });
    commitTasks(next);localStorage.setItem(settingsKey,JSON.stringify({...settings,groups}));
    return {...await call('list'),trash:(await call('list',true)).tasks};
  }
  if(action==='remove'||action==='restore'){
    const next=structuredClone(readTasks()),task=next.find(t=>t.id===args[0]);if(!task)throw Error('This task is no longer available.');
    task.deleted=action==='remove';commitTasks(next);return true;
  }
  if(action==='settings'){
    const settings={...readSettings(),...args[0]};if(args[0])localStorage.setItem(settingsKey,JSON.stringify(settings));return settings;
  }
  if(action==='openLink'&&/^https?:\/\//i.test(args[0])){window.open(args[0],'_blank','noopener,noreferrer');return true;}
  if(action==='reveal')return true;
  throw Error('Unknown operation');
}
