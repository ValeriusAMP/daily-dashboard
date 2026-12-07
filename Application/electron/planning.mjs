// Shared calendar, group and recurrence rules for the Markdown repository and
// browser preview. Persistence adapters commit the returned changes together.
export const weekdays=[{day:1,short:'Mon',name:'Monday'},{day:2,short:'Tue',name:'Tuesday'},{day:3,short:'Wed',name:'Wednesday'},{day:4,short:'Thu',name:'Thursday'},{day:5,short:'Fri',name:'Friday'},{day:6,short:'Sat',name:'Saturday'},{day:0,short:'Sun',name:'Sunday'}];
export function localDate(now=new Date()){
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
export function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function weekdayOf(date){return new Date(date+'T12:00:00Z').getUTCDay();}
export function validateWeekdays(days){
  if(!Array.isArray(days)||!days.length||days.some(day=>!Number.isInteger(day)||day<0||day>6))throw Error('Choose at least one weekday.');
  return [...new Set(days)].sort((a,b)=>a-b);
}
export function scheduledDate(days,after,inclusive=false){
  days=validateWeekdays(days);if(!validDate(after))throw Error('Choose a valid deadline.');
  for(let offset=inclusive?0:1;offset<=7;offset++){
    const date=new Date(after+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+offset);
    if(days.includes(date.getUTCDay()))return date.toISOString().slice(0,10);
  }
}
export function repeatLabel(recurrence){return recurrence?`Weekly · ${weekdays.filter(d=>recurrence.weekdays.includes(d.day)).map(d=>d.short).join(', ')}`:'Does not repeat';}
export function normalizeGroupName(value){
  if(typeof value!=='string')throw Error('Give this group a name.');
  const name=value.trim().replace(/\s+/g,' ');
  if(!name||name.length>80)throw Error('Use a group name between 1 and 80 characters.');
  return name;
}
function mapOutsideFences(body,transform){
  let fence=null;
  return body.split('\n').map(line=>{
    const match=line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if(match){
      if(!fence)fence={char:match[1][0],length:match[1].length};
      else if(match[1][0]===fence.char&&match[1].length>=fence.length&&line.slice(match[0].length).trim()==='')fence=null;
      return line;
    }
    return fence?line:transform(line);
  }).join('\n');
}
export function resetChecklist(body){return mapOutsideFences(body,line=>line.replace(/^(\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+\[)[xX](\](?:\s|$))/,'$1 $2'));}
export function suggestTemplate(body){
  const items=[];mapOutsideFences(body,line=>{if(/^\s*(?:>\s*)*(?:[-+*]|\d+[.)])\s+\[[ xX]\](?:\s|$)/.test(line))items.push(line);return line;});
  return resetChecklist(items.join('\n'));
}
export function updatePlannedTask(tasks,id,patch,revision,{now=new Date(),newId=()=>crypto.randomUUID()}={}){
  const next=structuredClone(tasks),task=next.find(t=>t.id===id&&!t.deleted);
  if(!task)throw Error('This task is no longer available.');
  if(task.revision!==revision)throw Object.assign(Error('The document changed.'),{code:'CONFLICT'});
  const wasDone=task.status==='done';
  for(const field of ['title','status','priority','due','order','archived','body','group_id'])if(patch[field]!==undefined)task[field]=patch[field];
  if(typeof task.title!=='string'||!task.title.trim())throw Error('Give this task a title.');
  if(!['todo','doing','done'].includes(task.status)||!['high','medium','low'].includes(task.priority))throw Error('Invalid task properties.');
  if(task.due&&!validDate(task.due))throw Error('Choose a valid deadline.');
  if(typeof task.body!=='string'||!Number.isFinite(task.order)||typeof task.archived!=='boolean')throw Error('Invalid task properties.');
  if(task.group_id!==undefined&&typeof task.group_id!=='string')throw Error('Choose a valid group.');
  if(patch.recurrence!==undefined){
    if(task.recurrence_next_id&&(patch.recurrence===null||patch.recurrence.template!==task.recurrence?.template||JSON.stringify(validateWeekdays(patch.recurrence.weekdays))!==JSON.stringify(task.recurrence?.weekdays)))throw Error('Edit repeat settings on the next occurrence instead.');
    if(patch.recurrence===null)delete task.recurrence;
    else{
      if(patch.recurrence.frequency!=='weekly'||typeof patch.recurrence.template!=='string')throw Error('Choose a weekly schedule and starting content.');
      task.recurrence={frequency:'weekly',weekdays:validateWeekdays(patch.recurrence.weekdays),template:patch.recurrence.template,series_id:task.recurrence?.series_id||newId()};
      if(!task.due)throw Error('Choose the first deadline for this repeating task.');
    }
  }
  let created=null;
  if(!wasDone&&task.status==='done'&&task.recurrence&&!task.recurrence_next_id){
    const due=scheduledDate(task.recurrence.weekdays,task.due&&task.due>localDate(now)?task.due:localDate(now));
    // Retain a permanent next ID on the completed occurrence, even when the
    // successor is later archived/deleted. Reopening history never forks it.
    const existing=next.find(t=>t.recurrence_previous_id===id);
    if(existing)task.recurrence_next_id=existing.id;
    else{
      created={schema_version:1,id:newId(),title:task.title,status:'todo',priority:task.priority,due,order:now.getTime(),archived:false,body:resetChecklist(task.recurrence.template),group_id:task.group_id||'',recurrence:structuredClone(task.recurrence),recurrence_previous_id:id,revision:newId()};
      task.recurrence_next_id=created.id;next.push(created);
    }
  }
  task.revision=newId();
  return {tasks:next,task,created};
}
