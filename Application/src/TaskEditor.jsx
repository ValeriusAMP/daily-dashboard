import { useEffect,useRef,useState,forwardRef,useImperativeHandle } from 'react';
import { X, Maximize2, Minimize2, MoreHorizontal, Archive, Trash2, Check, AlertCircle, Copy, RotateCcw, Repeat2 } from 'lucide-react';
import TabletSwipe from './TabletSwipe';
import MarkdownEditor from './MarkdownEditor';
import {call,supportsPlanning} from './api';
import RecurrenceDialog from './RecurrenceDialog';
import DeadlinePicker from './DeadlinePicker';
import {repeatLabel} from './planning.mjs';
export default forwardRef(function TaskEditor({task,onSaved,onClose,onArchive,onDelete,expanded,setExpanded,missing,groups=[],onNewGroup,onNextOccurrence},ref){
 const [draft,setDraft]=useState(task),[state,setState]=useState('saved'),[message,setMessage]=useState(''),[source,setSource]=useState(false),[menu,setMenu]=useState(false);
 const [repeatOpen,setRepeatOpen]=useState(false);
 const current=useRef(task),base=useRef(task),dirty=useRef(false),timer=useRef(),inflight=useRef(),conflict=useRef(false),mounted=useRef(true);
 const save=async()=>{
   clearTimeout(timer.current);if(inflight.current){await inflight.current;return dirty.current&&!conflict.current?save():!dirty.current;}
   if(!dirty.current)return true;if(conflict.current)return false;
   const snapshot=current.current,version=base.current.revision;setState('saving');
   inflight.current=(async()=>{try{
     const {title,status,priority,due,body,order,archived,group_id,recurrence}=snapshot;
     const planning=supportsPlanning?{group_id:group_id||'',...(recurrence!==undefined||base.current.recurrence?{recurrence:recurrence||null}:{})}:{};
     const {next_occurrence,...saved}=await call('update',snapshot.id,{title,status,priority,due:due||'',body,order,archived,...planning},version);
     base.current=saved;onSaved(saved,next_occurrence);
     if(current.current===snapshot){dirty.current=false;current.current=saved;if(mounted.current){setDraft(saved);setState('saved');}}
     else if(mounted.current)setState('unsaved');return true;
   }catch(e){if(e.code==='CONFLICT'){conflict.current=true;}if(mounted.current){setState(e.code==='CONFLICT'?'conflict':'error');setMessage(e.message);}return false;}finally{inflight.current=null;}})();
   const ok=await inflight.current;return ok&&dirty.current?save():ok;
 };
 useImperativeHandle(ref,()=>({flush:save,isDirty:()=>dirty.current}));
 useEffect(()=>()=>{mounted.current=false;clearTimeout(timer.current);},[]);
 useEffect(()=>{if(task.revision===base.current.revision||inflight.current)return;
   if(dirty.current){conflict.current=true;clearTimeout(timer.current);setState('conflict');setMessage('This document changed outside the app. Choose which version to continue with.');}
   else{base.current=task;current.current=task;setDraft(task);}
 },[task]);
 useEffect(()=>{if(missing){conflict.current=true;clearTimeout(timer.current);setState('conflict');setMessage('This document was removed outside the app. Save your draft as a new task.');}},[missing]);
 useEffect(()=>{const guard=e=>{if(dirty.current){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[]);
 const edit=patch=>{const next={...current.current,...patch};current.current=next;dirty.current=true;setDraft(next);if(!conflict.current){setState('unsaved');clearTimeout(timer.current);timer.current=setTimeout(save,650);}};
 const reload=()=>{base.current=task;current.current=task;dirty.current=false;conflict.current=false;setDraft(task);setState('saved');setMessage('');};
 const keepNew=async()=>{try{const t=await call('create',{title:`${draft.title} (recovered)`,status:draft.status,priority:draft.priority,body:draft.body});const full=draft.due?await call('update',t.id,{due:draft.due},t.revision):t;dirty.current=false;onSaved(full);onClose(true);}catch(e){setMessage(e.message);}};
 const tabletSwipe=import.meta.env.MODE==='tablet'||window.dashboard?.platform==='android';
 return <aside className={`editor-panel ${expanded?'expanded':''}`} aria-label="Task editor">
  <div className="editor-toolbar"><span className={`save-state ${state}`}><span className="save-dot"/>{({saved:'Saved to Markdown',saving:'Saving…',unsaved:'Unsaved changes',error:'Could not save',conflict:'Review external change'})[state]}</span>{tabletSwipe&&<TabletSwipe onClose={()=>onClose()}/>}<div className="icon-group"><button className={source?'mode active':'mode'} onClick={()=>setSource(!source)} title="Toggle Markdown source">{source?'Live preview':'</> Source'}</button><button className="icon-button" title={expanded?'Restore board':'Expand editor'} onClick={()=>setExpanded(!expanded)}>{expanded?<Minimize2/>:<Maximize2/>}</button><button className="icon-button" title="Close editor" onClick={()=>onClose()}><X/></button></div></div>
  <div className="editor-scroll">
   <div className="editor-eyebrow"><span>Task document</span><div className="task-document-actions"><button className="editor-archive-button" onClick={()=>onArchive(task)}><Archive size={14}/>{task.archived?'Restore to board':'Archive'}</button><div className="menu-wrap"><button className="icon-button" aria-label="Task actions" onClick={()=>setMenu(!menu)}><MoreHorizontal/></button>{menu&&<div className="popover"><button onClick={()=>onArchive(task)}><Archive size={15}/>{task.archived?'Restore to board':'Archive task'}</button><button onClick={()=>onDelete(task)}><Trash2 size={15}/>Move to recovery</button></div>}</div></div></div>
   <textarea className="editor-title" rows={2} aria-label="Task title" value={draft.title} onChange={e=>edit({title:e.target.value.replace(/\n/g,'')})}/>
   <div className="properties"><label>Status<select value={draft.status} onChange={e=>edit({status:e.target.value})}><option value="todo">To do</option><option value="doing">Doing</option><option value="done">Done</option></select></label><label>Priority<select value={draft.priority} onChange={e=>edit({priority:e.target.value})}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>{import.meta.env.MODE==='tablet'||window.dashboard?.platform==='android'?<DeadlinePicker value={draft.due} onChange={due=>edit({due})}/>:<label className="date-property">Deadline<div><input aria-label="Deadline" type="date" value={draft.due||''} onChange={e=>edit({due:e.target.value})}/>{draft.due&&<button className="icon-button" title="Clear deadline" onClick={()=>edit({due:''})}><X size={12}/></button>}</div></label>}</div>
   {supportsPlanning&&<div className="planning-properties"><label>Group<select aria-label="Task group" value={draft.group_id||''} onChange={e=>{if(e.target.value==='__new__')onNewGroup(group=>edit({group_id:group.id}));else edit({group_id:e.target.value});}}><option value="">No group</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}<option value="__new__">+ New group…</option></select></label><div className="repeat-property"><span>Repeat</span><button className="repeat-settings-button" aria-label="Repeat settings" disabled={draft.status==='done'||draft.archived||!!draft.recurrence_next_id} onClick={()=>setRepeatOpen(true)}><Repeat2 size={13}/>{repeatLabel(draft.recurrence)}</button></div>{draft.recurrence_next_id?<button className="next-occurrence-link" onClick={()=>onNextOccurrence(draft.recurrence_next_id)}>Open next occurrence <ArrowNext/></button>:draft.recurrence&&<p className="planning-help">Move to Done to prepare the next occurrence. Archiving alone does not repeat it.</p>}</div>}
   {(state==='error'||state==='conflict')&&<div className="save-alert" role="alert"><AlertCircle size={17}/><div><p>{message}</p><div className="alert-actions">{state==='error'?<button onClick={save}>Retry save</button>:<>{!missing&&<button onClick={reload}><RotateCcw size={12}/>Use file version</button>}<button onClick={keepNew}>Save draft as new task</button></>}<button onClick={async()=>{if(window.dashboard)await call('clipboardWrite',current.current.body);else await navigator.clipboard.writeText(current.current.body);setMessage('Draft copied to clipboard.');}}><Copy size={12}/>Copy draft</button></div></div></div>}
   <div className="document-rule"/><MarkdownEditor taskId={task.id} value={draft.body} onChange={body=>edit({body})} source={source}/>
   <div className="document-end"><span/>Markdown · stored on your device<span/></div>
  </div>
  {repeatOpen&&<RecurrenceDialog task={draft} onClose={()=>setRepeatOpen(false)} onSave={patch=>{edit(patch);setRepeatOpen(false);}}/>}
 </aside>;
});
function ArrowNext(){return <span aria-hidden="true">↗</span>;}
