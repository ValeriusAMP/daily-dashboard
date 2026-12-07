const {test}=require('node:test');
const assert=require('node:assert/strict');
const rules=import('../src/planning.mjs');
const base=()=>({id:'one',title:'Weekly review',body:'- [x] Review meetings\n\nThis week: authority XX called.',status:'doing',priority:'high',due:'2026-11-09',order:1000,archived:false,revision:'initial',group_id:'engagement',recurrence:{frequency:'weekly',weekdays:[1],series_id:'series',template:'## Review\n\n- [x] Review meetings\n  - [X] Prepare materials'}});
const options=(date='2026-11-09')=>({now:new Date(date+'T12:00:00Z')});
test('weekly dates keep weekdays, honor early completion, skip missed weeks and cross calendar boundaries',async()=>{
 const {scheduledDate,updatePlannedTask}=await rules;
 assert.equal(scheduledDate([1],'2026-11-09'),'2026-11-16');
 assert.equal(scheduledDate([1,4],'2026-11-25'),'2026-11-26');
 assert.equal(scheduledDate([1],'2026-12-31'),'2027-01-04');
 assert.equal(scheduledDate([1],'2026-11-08',true),'2026-11-09');
 assert.equal(updatePlannedTask([base()],'one',{status:'done'},'initial',options('2026-11-08')).created.due,'2026-11-16');
 assert.equal(updatePlannedTask([base()],'one',{status:'done'},'initial',options('2026-11-25')).created.due,'2026-11-30');
});
test('completion preserves the occurrence and prepares a fresh template copy with the same group and priority',async()=>{
 const {updatePlannedTask}=await rules,original=base(),result=updatePlannedTask([original],'one',{status:'done'},'initial',options());
 assert.equal(original.status,'doing');assert.equal(result.task.body,original.body);assert.equal(result.task.due,original.due);assert.equal(result.task.status,'done');assert.equal(result.task.archived,false);
 assert.equal(result.created.status,'todo');assert.equal(result.created.group_id,'engagement');assert.equal(result.created.priority,'high');assert.equal(result.created.title,original.title);assert.equal(result.created.due,'2026-11-16');
 assert.equal(result.created.body,'## Review\n\n- [ ] Review meetings\n  - [ ] Prepare materials');assert.ok(!result.created.body.includes('authority XX'));assert.notEqual(result.created.id,original.id);
 assert.equal(result.task.recurrence_next_id,result.created.id);assert.equal(result.created.recurrence_previous_id,original.id);assert.equal(result.created.recurrence.series_id,'series');
});
test('reopening/recompleting or editing a completed occurrence cannot fork the series',async()=>{
 const {updatePlannedTask}=await rules;
 let result=updatePlannedTask([base()],'one',{status:'done'},'initial',options());const nextId=result.created.id;
 result=updatePlannedTask(result.tasks,'one',{status:'doing'},result.task.revision,options());
 result=updatePlannedTask(result.tasks,'one',{status:'done'},result.task.revision,options());
 assert.equal(result.created,null);assert.equal(result.tasks.length,2);assert.equal(result.task.recurrence_next_id,nextId);
 result=updatePlannedTask(result.tasks,'one',{body:'Historical notes revised',recurrence:base().recurrence},result.task.revision,options());assert.equal(result.tasks.length,2);
 assert.throws(()=>updatePlannedTask(result.tasks,'one',{recurrence:null},result.task.revision,options()),/next occurrence/);
});
test('archiving does not repeat; a deleted successor does not permit a duplicate; subsequent occurrences form a chain',async()=>{
 const {updatePlannedTask}=await rules;
 let result=updatePlannedTask([base()],'one',{archived:true},'initial',options());assert.equal(result.created,null);assert.equal(result.tasks.length,1);
 result=updatePlannedTask([base()],'one',{status:'done'},'initial',options());const child=result.created;
 const later=updatePlannedTask(result.tasks,child.id,{status:'done'},child.revision,options('2026-11-16'));assert.equal(later.tasks.length,3);assert.equal(later.created.due,'2026-11-23');assert.equal(later.created.recurrence_previous_id,child.id);
 result.tasks.find(t=>t.id===child.id).deleted=true;
 result=updatePlannedTask(result.tasks,'one',{status:'doing'},result.task.revision,options());result=updatePlannedTask(result.tasks,'one',{status:'done'},result.task.revision,options());assert.equal(result.tasks.length,2);assert.equal(result.created,null);
});
test('disabling repeat on the open occurrence stops generation; invalid/stale updates leave inputs unchanged',async()=>{
 const {updatePlannedTask}=await rules,original=base();
 assert.throws(()=>updatePlannedTask([original],'one',{status:'done'},'stale',options()),/document changed/);
 assert.throws(()=>updatePlannedTask([original],'one',{recurrence:{frequency:'weekly',weekdays:[],template:''}},'initial',options()),/weekday/);
 assert.throws(()=>updatePlannedTask([original],'one',{due:'2026-02-30'},'initial',options()),/deadline/);assert.equal(original.revision,'initial');
 let result=updatePlannedTask([original],'one',{recurrence:null},'initial',options());result=updatePlannedTask(result.tasks,'one',{status:'done'},result.task.revision,options());assert.equal(result.created,null);
});
test('template suggestions include only checklists and reset real checkboxes without changing code examples',async()=>{
 const {suggestTemplate,resetChecklist}=await rules;
 const body='Weekly notes\n- [x] Prepare\n  - [X] Check\n```md\n- [x] Literal example\n```\nOther notes';
 assert.equal(suggestTemplate(body),'- [ ] Prepare\n  - [ ] Check');
 assert.equal(resetChecklist(body),'Weekly notes\n- [ ] Prepare\n  - [ ] Check\n```md\n- [x] Literal example\n```\nOther notes');
});
test('group names accept Unicode and collapse whitespace; bad names are rejected',async()=>{
 const {normalizeGroupName}=await rules;assert.equal(normalizeGroupName('  Stakeholder   Engagement  '),'Stakeholder Engagement');assert.equal(normalizeGroupName('政府协会'),'政府协会');assert.throws(()=>normalizeGroupName('  '),/group name/);assert.throws(()=>normalizeGroupName('x'.repeat(81)),/80/);
});
