import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Plus, Search, FolderOpen, Archive, LayoutGrid, MoreHorizontal, ArrowUpRight, RotateCcw, X, ChevronDown, Circle, CircleDashed, CheckCircle2, ArrowRight, AlertCircle, Trash2, Sun, Moon, Keyboard} from 'lucide-react';
import {call,isDesktop,supportsPlanning,scrollPreview} from './api';
import TaskEditor from './TaskEditor';
import './styles.css';
import './themes.css';
import DateParts from './DateParts';
import {initialTheme,applyTheme} from './theme';
import Appearance,{readAppearance,saveAppearance} from './Appearance.jsx';
import WorkspaceHeadline from './WorkspaceHeadline';
import ArchiveExport from './ArchiveExport';
import './polish.css';
import './refinements.css';
import ContextMenu from './ContextMenu';
import ShortcutGuide from './ShortcutGuide';
import TaskBadges from './TaskBadges';
import GroupDialog from './GroupDialog';
import UpdatePrompt,{useDashboardUpdates} from './UpdatePrompt';
import './planning.css';
import Alerts from './Alerts.jsx';
import './tablet.css';
const androidWebView=window.dashboard?.platform==='android';
const tabletLayout=import.meta.env.MODE==='tablet'||androidWebView;
const statuses=['todo','doing','done'],priorities=['high','medium','low'];
const names={todo:'To do',doing:'Doing',done:'Done',high:'High',medium:'Medium',low:'Low'};
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function deadline(t){if(!t.due)return null;const date=today();const active=t.status!=='done'&&!t.archived;return {kind:active&&t.due<date?'overdue':active&&t.due===date?'today':'normal',text:active&&t.due<date?'Overdue':active&&t.due===date?'Today':new Date(t.due+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}),date:t.due};}
function Due({task}){const d=deadline(task);return d&&<time className={`deadline ${d.kind}`} dateTime={d.date} title={`${d.date}${d.kind==='normal'?'':` · ${d.text}`}`}><DateParts date={d.date} year={d.date.slice(0,4)!==String(new Date().getFullYear())}/>{d.kind!=='normal'&&<span className="deadline-state">{d.kind==='overdue'&&<AlertCircle size={10}/>} {d.text}</span>}</time>;}
function mergeUnavailable(tasks,previous,files){
 if(!files.size)return tasks;
 const ids=new Set(tasks.map(task=>task.id));
 return [...tasks,...previous.filter(task=>files.has(task.filename)&&!ids.has(task.id))];
}
function App(){
 const updates=useDashboardUpdates();
 const [theme,setTheme]=useState(initialTheme);
 const [appearance,setAppearance]=useState(readAppearance),[appearanceMode,setAppearanceMode]=useState(null);
 useLayoutEffect(()=>{document.documentElement.dataset.accent=appearance.accent;},[appearance.accent]);
 useEffect(()=>{
   if(!isDesktop)return;
   const action=window.dashboard.platform==='android'?'refreshLogo':'setWindowLogo';
   call(action,appearance.logo).catch(error=>console.warn('Could not update app icon:',error.message));
 },[appearance.logo]);
 const [groups,setGroups]=useState([]),[groupFilter,setGroupFilter]=useState('all'),[groupDialog,setGroupDialog]=useState(null);
 const [guide,setGuide]=useState(false),[cardMenu,setCardMenu]=useState(null);
 const toastTimer=useRef(),archiveBusy=useRef(new Set());
 useEffect(()=>()=>clearTimeout(toastTimer.current),[]);
 const [exporting,setExporting]=useState(false),[exportReceipt,setExportReceipt]=useState(null);
 useLayoutEffect(()=>applyTheme(theme),[theme]);
 const [tasks,setTasks]=useState([]),[folder,setFolder]=useState(null),[issues,setIssues]=useState([]),[view,setView]=useState('board'),[query,setQuery]=useState(''),[scope,setScope]=useState('active'),[selected,setSelected]=useState(null),[expanded,setExpanded]=useState(false),[width,setWidth]=useState(480),[menu,setMenu]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState(''),[drag,setDrag]=useState(null),[target,setTarget]=useState(null),[adding,setAdding]=useState(null),[title,setTitle]=useState(''),[trash,setTrash]=useState([]),[showIssues,setShowIssues]=useState(false);
 const editor=useRef(),search=useRef(),selectedCache=useRef(),viewRef=useRef(view),loading=useRef(false),boardVersion=useRef(''),workspaceEpoch=useRef(0),lastUnavailable=useRef('');viewRef.current=view;
 useEffect(()=>{
  if(!isDesktop||!window.dashboard.onBeforeClose)return;
  return window.dashboard.onBeforeClose(async()=>!editor.current||await editor.current.flush());
 },[]);
 const notify=(text,undo=null)=>{clearTimeout(toastTimer.current);setToast({text,undo});toastTimer.current=setTimeout(()=>setToast(''),undo?8000:4000);};
 const refresh=async()=>{
  if(loading.current)return;loading.current=true;const epoch=workspaceEpoch.current;
  try{
   const data=await call('list');
   if(epoch!==workspaceEpoch.current)return;
   // Retain a last-known task for a listed file that temporarily could not be read.
   const unavailable=new Set(data.unavailableFiles||[]),signature=JSON.stringify([...unavailable].sort());
   const fileIssues=data.issues.filter(issue=>signature===lastUnavailable.current||![...unavailable].some(file=>issue.startsWith(`${file}:`)));
   lastUnavailable.current=signature;
   // Keep external-file polling, without redrawing an unchanged board every tick.
   // Include the calendar day so deadline labels still update across midnight.
   const version=JSON.stringify([data.folder,today(),data.tasks.map(t=>[t.id,t.revision,t.filename]),data.groups,signature]);
   if(version!==boardVersion.current){boardVersion.current=version;setTasks(old=>mergeUnavailable(data.tasks,old,unavailable));}
   // Recovered group names can be inferred from Markdown rather than the registry.
   if(!unavailable.size)setGroups(old=>JSON.stringify(old)===JSON.stringify(data.groups||[])?old:data.groups||[]);
   setFolder(data.folder);setIssues(old=>JSON.stringify(old)===JSON.stringify(fileIssues)?old:fileIssues);
   if(viewRef.current==='recovery'){
    const next=await call('list',true);
    if(epoch===workspaceEpoch.current&&viewRef.current==='recovery')setTrash(old=>{
     const merged=mergeUnavailable(next.tasks,old,new Set(next.unavailableFiles||[]));return JSON.stringify(old)===JSON.stringify(merged)?old:merged;
    });
   }
  }catch(e){setError(e.message);}finally{loading.current=false;}
 };
 useEffect(()=>{refresh();call('settings').then(s=>{if(s?.panelWidth)setWidth(s.panelWidth);}).catch(()=>{});const id=setInterval(refresh,1600);return()=>clearInterval(id);},[]);
 useEffect(()=>{const key=e=>{if(e.target.closest('[role=dialog]')){if(e.key==='F1'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'))e.preventDefault();return;}if(e.key==='F1'){e.preventDefault();setCardMenu(null);setGuide(true);return;}if((e.key==='/'&&!e.target.closest('input,textarea,.cm-editor'))||((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='k')){e.preventDefault();search.current?.focus();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();editor.current?.flush();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 const flush=async()=>!editor.current||await editor.current.flush();
 const exportArchive=async()=>{
  if(exporting)return;setExporting(true);setError('');setExportReceipt(null);
  try{
   if(!await flush())return;
   // Close the saved editor so it cannot acquire new edits while the file picker is open.
   setSelected(null);setExpanded(false);
   const result=await call('exportArchive');
   if(result){setExportReceipt(result);await refresh();}
  }catch(e){setError(`Export could not finish: ${e.message}`);}
  finally{setExporting(false);}
 };
 const open=async t=>{if(!await flush())return;if(selected===t.id){setSelected(null);setExpanded(false);return;}selectedCache.current=t;setSelected(t.id);setExpanded(false);};
 const close=async force=>{if(force===true||await flush()){setSelected(null);setExpanded(false);}};
 useEffect(()=>window.dashboard?.onBack?.(async()=>{
  const wheel=document.querySelector('.inline-format-wheel');
  if(wheel){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));return false;}
  const dialog=[...document.querySelectorAll('[role="dialog"]')].at(-1);
  if(dialog){dialog.querySelector('.utility-dialog-header button')?.click();return false;}
  if(adding){setAdding(null);return false;}
  if(cardMenu){setCardMenu(null);return false;}
  if(menu){setMenu(false);return false;}
  const editorMenu=document.querySelector('.editor-panel .popover');
  if(editorMenu){editorMenu.previousElementSibling?.click();return false;}
  const context=[...document.querySelectorAll('.context-menu')].at(-1);
  if(context){context.querySelector('button')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));return false;}
  if(selected){await close();return false;}
  return true;
 }),[adding,cardMenu,menu,selected]);
 const saved=(t,next)=>{
  workspaceEpoch.current++;boardVersion.current='';
  setTasks(old=>{const changes=new Map([t,...(next?[next]:[])].map(item=>[item.id,item]));return [...old.map(item=>changes.get(item.id)||item),...[...changes.values()].filter(item=>!old.some(x=>x.id===item.id))];});
  if(t.id===selected)selectedCache.current=t;
  if(next)notify('Next occurrence prepared · '+new Date(next.due+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}));
 };
 const selectGroup=async id=>{if(!await flush())return;setGroupFilter(id);setSelected(null);setExpanded(false);};
 const createGroup=async name=>{const group=await call('createGroup',name);const callback=groupDialog?.onCreated;setGroups(old=>[...old,group]);setGroupDialog(null);if(callback)await callback(group);};
 const deleteGroup=async id=>{
   if(!await flush())throw Error('Save or recover the open task draft before deleting the group.');
   setSelected(null);setExpanded(false);
   const data=await call('deleteGroup',id);
   workspaceEpoch.current++;boardVersion.current='';
   setGroups(data.groups);setTasks(data.tasks);setTrash(data.trash);setGroupFilter('all');setGroupDialog(null);
   notify('Group deleted. Tasks kept in No group.');
 };
 const showNext=async id=>{if(!await flush())return;try{const data=await call('list'),next=data.tasks.find(t=>t.id===id);if(!next)throw Error('The next occurrence is in Recovery or no longer available.');setTasks(data.tasks);setGroupFilter(current=>current==='all'||(current==='ungrouped'?!next.group_id:next.group_id===current)?current:'all');setQuery('');setView(next.archived?'archive':'board');selectedCache.current=next;setSelected(next.id);setExpanded(false);}catch(e){setError(e.message);}};
 const navigate=async next=>{if(!await flush())return;setSelected(null);setView(next);setQuery('');setMenu(false);if(next==='recovery')setTrash((await call('list',true)).tasks);};
 const choose=async()=>{if(!await flush())return;try{const data=await call('choose');if(data){setSelected(null);setExportReceipt(null);setToast('');setCardMenu(null);setTasks(data.tasks);setGroups(data.groups||[]);setGroupFilter('all');setFolder(data.folder);setIssues(data.issues);setView('board');}}catch(e){setError(e.message);}};
 const create=async e=>{e?.preventDefault();if(!title.trim())return;try{if(!await flush())return;const t=await call('create',{title:title.trim(),...adding});saved(t);setAdding(null);setTitle('');setQuery('');open(t);}catch(e){setError(e.message);}};
 const update=async(t,patch)=>{if(!await flush())return;try{const latest=(await call('list')).tasks.find(x=>x.id===t.id);if(!latest)throw Error('Task no longer exists');const {next_occurrence,...result}=await call('update',t.id,patch,latest.revision);saved(result,next_occurrence);return result;}catch(e){setError(e.message);return false;}};
 const archive=async t=>{
  if(archiveBusy.current.has(t.id))return;archiveBusy.current.add(t.id);
  const wasArchived=!!t.archived;
  try{const result=await update(t,{archived:!wasArchived});if(result){if(selected===t.id){setSelected(null);setExpanded(false);}notify(wasArchived?'Task restored to board':'Task archived',wasArchived?null:{task:result,folder});}}
  finally{archiveBusy.current.delete(t.id);}
 };
 const undoArchive=async receipt=>{
  if(receipt.folder!==folder||archiveBusy.current.has(receipt.task.id))return;
  archiveBusy.current.add(receipt.task.id);
  try{
   if(!await flush())return;
   const latest=(await call('list')).tasks.find(t=>t.id===receipt.task.id);
   if(!latest||!latest.archived||latest.revision!==receipt.task.revision)throw Error('This task changed after archiving. Review it in Archive before restoring.');
   saved(await call('update',latest.id,{archived:false},latest.revision));notify('Task restored to board');
  }catch(e){setError(e.message);}finally{archiveBusy.current.delete(receipt.task.id);}
 };
 const taskContext=(e,t)=>{e.preventDefault();setCardMenu({x:e.clientX||24,y:e.clientY||180,task:t});};
 const dropArchive=e=>{e.preventDefault();const task=tasks.find(t=>t.id===drag);setDrag(null);setTarget(null);if(task&&!task.archived)archive(task);};
 const remove=async t=>{if(!await flush())return;try{const latest=(await call('list')).tasks.find(x=>x.id===t.id);await call('remove',t.id,latest.revision);setSelected(null);await refresh();notify('Task moved to recovery');}catch(e){setError(e.message);}};
 const restore=async t=>{try{await call('restore',t.id);await refresh();notify('Task recovered');}catch(e){setError(e.message);}};
 const move=async(status,priority,before)=>{setTarget(null);if(!drag)return;const t=tasks.find(x=>x.id===drag);setDrag(null);if(!t||before===t.id)return;const cell=tasks.filter(x=>!x.archived&&x.id!==t.id&&x.status===status&&x.priority===priority).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));const index=before?cell.findIndex(x=>x.id===before):cell.length;const prev=cell[index-1]?.order,next=cell[index]?.order;const order=prev===undefined?(next===undefined?1000:next-1000):next===undefined?prev+1000:(prev+next)/2;await update(t,{status,priority,order});};
 const resizeDrag=useRef(null);
 const clampWidth=value=>tabletLayout?Math.max(350,Math.min(innerWidth-460,value)):Math.min(innerWidth*.65,Math.max(360,value));
 const changedWidth=(a,b)=>Math.abs(a-b)>=.5;
 const saveWidth=panelWidth=>call('settings',{panelWidth}).catch(()=>{});
 const resize=e=>{
  if(!e.isPrimary||e.button!==0)return;
  const grip=e.currentTarget,panel=grip.nextElementSibling;
  if(!panel)return;
  e.preventDefault();grip.focus({preventScroll:true});grip.setPointerCapture(e.pointerId);
  const initial=panel.getBoundingClientRect().width;
  resizeDrag.current={id:e.pointerId,start:e.clientX,initial,previous:width,next:initial};
 };
 const moveResize=e=>{
  const drag=resizeDrag.current;if(drag?.id!==e.pointerId)return;
  if(!drag.changed&&Math.abs(drag.start-e.clientX)<4)return;
  const next=clampWidth(drag.initial+drag.start-e.clientX);
  if(!changedWidth(next,drag.next))return;
  drag.changed=true;drag.next=next;setWidth(next);
 };
 const endResize=(e,commit)=>{const drag=resizeDrag.current;if(drag?.id!==e.pointerId)return;resizeDrag.current=null;if(!drag.changed)return;if(commit&&changedWidth(drag.next,drag.initial))saveWidth(drag.next);else setWidth(drag.previous);};
 const active=tasks.filter(t=>!t.archived),archived=tasks.filter(t=>t.archived);const searching=!!query.trim();const collection=view==='recovery'?trash:searching?(scope==='archive'?archived:active):view==='archive'?archived:active;const inGroup=t=>groupFilter==='all'||(groupFilter==='ungrouped'?!t.group_id:t.group_id===groupFilter);const visibleActive=active.filter(inGroup);const results=collection.filter(inGroup).filter(t=>(t.title+' '+t.body+' '+(t.group_name||'')).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.order-b.order);
 let task=tasks.find(t=>t.id===selected);if(task)selectedCache.current=task;else if(selected)task=selectedCache.current;
 const selectedGroup=groups.find(group=>group.id===groupFilter);
 const begin=(status='todo',priority='medium')=>{setTitle('');setAdding({status,priority,...(supportsPlanning&&groupFilter!=='all'&&groupFilter!=='ungrouped'?{group_id:groupFilter}:{})});};
 const flatScroll=scrollPreview&&new URLSearchParams(location.search).get('scroll-test')==='flat';
 return <div className={`app${tabletLayout?' tablet-layout':''}${androidWebView?' android-webview':''}${flatScroll?' scroll-probe-flat':''}`}>
 {appearanceMode&&<Appearance mode={appearanceMode} value={appearance} onPin={window.dashboard?.platform==='android'?logo=>call('pinLogo',logo):undefined} onSave={value=>{saveAppearance(value);setAppearance(value);}} onClose={()=>setAppearanceMode(null)}/>}
 <header className="masthead"><div className="brand"><button type="button" className="brand-logo" aria-label="Change dashboard logo" title="Change dashboard logo" onClick={()=>setAppearanceMode('logo')}><img src={appearance.logo||(theme==='light'?'./logo-light.svg':'./logo.svg')} alt=""/></button><div><span className="wordmark">Daily Dashboard</span><span className="edition">A little clarity. Every day.</span></div></div><button className="folder-switch" onClick={choose} title={folder||'Choose task folder'}><FolderOpen size={14}/><span>{folder?folder.split(/[\\/]/).pop():'Choose task folder'}</span><ChevronDown size={12}/></button><div className="header-right"><span className="local-indicator"><i/>{isDesktop?'Local workspace':tabletLayout?'Tablet preview':'Design preview'}</span><span className="header-date"><DateParts date={new Date()} long year/></span></div></header>
 <div className="nav-toolbar"><nav aria-label="Workspace views"><button className={view==='board'?'active':''} onClick={()=>navigate('board')}><LayoutGrid size={14}/>Board<span>{active.length}</span></button><button className={`${view==='archive'?'active':''} ${drag?'archive-drop-ready':''} ${target==='archive'?'archive-drop-active':''}`} aria-label={drag?'Drop to archive':undefined} onClick={()=>navigate('archive')} onDragOver={e=>{if(drag){e.preventDefault();e.dataTransfer.dropEffect='move';setTarget('archive');}}} onDragLeave={()=>{if(target==='archive')setTarget(null);}} onDrop={dropArchive}><Archive size={14}/>{drag?'Drop to archive':'Archive'}<span>{archived.length}</span></button>{view==='recovery'&&<button className="active"><RotateCcw size={14}/>Recovery</button>}</nav><Alerts/><div className="toolbar-actions"><div className="search-box"><Search size={15}/><input ref={search} aria-label="Search tasks" placeholder="Search tasks & notes" value={query} onChange={e=>setQuery(e.target.value)}/>{query?<button title="Clear search" onClick={()=>setQuery('')}><X size={13}/></button>:<kbd>Ctrl K</kbd>}</div><button className="icon-button theme-toggle" title={theme==='dark'?'Switch to light mode':'Switch to dark mode'} aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun/>:<Moon/>}</button><div className="menu-wrap"><button className="icon-button" aria-label="Workspace menu" onClick={()=>setMenu(!menu)}><MoreHorizontal/></button>{menu&&<div className="popover"><button onClick={()=>{setMenu(false);setAppearanceMode('all');}}>Personalization</button><button onClick={choose}><FolderOpen size={15}/>Change task folder</button><button onClick={()=>{setMenu(false);call('reveal').then(result=>{if(window.dashboard?.platform==='android'&&result)notify('Workspace backup saved');}).catch(e=>setError(e.message));}}><ArrowUpRight size={15}/>{window.dashboard?.platform==='android'?'Export workspace backup':'Open folder in Explorer'}</button><button onClick={()=>navigate('recovery')}><RotateCcw size={15}/>Deleted tasks</button>{updates.supported&&<button onClick={()=>{setMenu(false);updates.check(true);}}><ArrowUpRight size={15}/>Check for updates</button>}</div>}</div><button className="primary-button" onClick={()=>folder?begin():choose()}><Plus size={15}/>New task</button></div></div>
 {!isDesktop&&<div className="preview-banner">{scrollPreview?`Scroll test · ${flatScroll?'card blur off':'normal card blur'} · fling up and down to compare`:tabletLayout?'Tablet layout preview · sample data stays in this browser':'Groups & weekly tasks preview · example tasks stay in this browser. Click to edit; double-click for Markdown.'}</div>}
 {error&&<div className="global-alert" role="alert"><AlertCircle size={16}/><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={()=>setError('')}><X size={15}/></button></div>}
 {issues.length>0&&<div className="file-issues"><button onClick={()=>setShowIssues(!showIssues)}><AlertCircle size={14}/><span className="numeric-accent">{issues.length}</span> file{issues.length>1?'s':''} need attention <ChevronDown size={12}/></button>{showIssues&&<ul>{issues.map(x=><li key={x}>{x}</li>)}</ul>}</div>}
 <UpdatePrompt updates={updates} flush={flush}/>
 <main className={`workspace ${selected?'has-editor':''} ${expanded?'writing':''}`} style={{'--panel-width':`${width}px`}}>
 <section className="board-pane" aria-label="Task workspace">
 <div className="page-heading"><div><p className="eyebrow">Your workspace / <span className="numeric-accent">{view==='board'?'01':view==='archive'?'02':'03'}</span></p>{!searching&&view==='board'?<WorkspaceHeadline/>:<h1>{searching?'Find a little clarity.':view==='archive'?'Room for what’s next.':'Pick up where you left off.'}</h1>}</div><span className="page-note">{view==='board'?<><span className="numeric-accent">{active.length}</span> tasks · one step at a time</>:view==='archive'?'Finished work, kept close.':'Deleted documents stay recoverable.'}</span></div>
 {supportsPlanning&&folder&&<div className="group-filter-bar"><label>Group<select aria-label="Filter by group" value={groupFilter} onChange={e=>selectGroup(e.target.value)}><option value="all">All groups</option><option value="ungrouped">No group</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label><button className="new-group-button" onClick={()=>setGroupDialog({onCreated:group=>selectGroup(group.id)})}><Plus size={12}/>New group</button>{selectedGroup&&<button className="new-group-button" onClick={()=>setGroupDialog({group:selectedGroup})}><Trash2 size={12}/>Delete group…</button>}{groupFilter!=='all'&&<button className="clear-group-filter" onClick={()=>selectGroup('all')}>Clear filter<X size={12}/></button>}<span className="group-filter-count">{view==='board'&&!searching?visibleActive.length:results.length} tasks{groupFilter!=='all'?' in this group':''}</span></div>}
 {view==='archive'&&folder&&<ArchiveExport count={archived.length} exporting={exporting} receipt={exportReceipt} onExport={exportArchive} onDismiss={()=>setExportReceipt(null)}/>}
 {!folder?<div className="welcome"><FolderOpen size={30}/><h2>A home for your tasks.</h2><p>Choose a dedicated folder. Each task becomes a readable Markdown document, saved on your computer.</p><button className="primary-button" onClick={choose}>Choose task folder<ArrowRight size={16}/></button></div>:searching||view!=='board'?<div className="list-view">{searching&&view!=='recovery'&&<div className="search-scope"><span>Search in</span><button className={scope==='active'?'active':''} onClick={()=>setScope('active')}>Active tasks</button><button className={scope==='archive'?'active':''} onClick={()=>setScope('archive')}>Archive</button><span className="result-count"><span className="numeric-accent">{results.length}</span> results</span></div>}{results.length===0&&<div className="empty-list"><Search size={24}/><h2>{searching?'No matching tasks.':view==='archive'?'A fresh archive.':'Nothing to recover.'}</h2><p>{searching?'Try a word from a title or document.':view==='archive'?'Archive completed tasks when you’re ready to clear some space.':'Deleted tasks will appear here.'}</p></div>}{results.map(t=><div key={t.id} className="result-row" onContextMenu={view==='recovery'?undefined:e=>taskContext(e,t)}><div className="result-task-copy"><button className="result-open" onClick={()=>view!=='recovery'&&open(t)}><span className="result-title">{t.title}</span><span className="result-excerpt">{t.body.replace(/[#*`>\[\]]/g,'').trim().slice(0,160)||'An open page, ready for your thoughts.'}</span><span className="result-location">{names[t.priority]} priority · {names[t.status]}</span></button>{supportsPlanning&&<TaskBadges task={t} groups={groups} onGroup={selectGroup}/>}</div><Due task={t}/>{view==='recovery'?<button className="text-button" onClick={()=>restore(t)}><RotateCcw size={14}/>Recover</button>:view==='archive'?<button className="text-button" onClick={()=>archive(t)}>Restore<ArrowUpRight size={14}/></button>:<button className="row-archive" aria-label={`Archive ${t.title}`} title="Archive task" onClick={()=>archive(t)}><Archive size={16}/></button>}</div>)}</div>:<div className="board-scroll"><div className="board-grid"><div className="grid-corner">Priority</div>{statuses.map((s,i)=><div className={`column-heading ${s}`} key={s}>{i===0?<CircleDashed/>:i===1?<Circle/>:<CheckCircle2/>}<h2>{names[s]}</h2><span>{visibleActive.filter(t=>t.status===s).length}</span></div>)}{priorities.map((p,i)=><React.Fragment key={p}><div className={`priority-heading ${p}`}><span className="priority-mark">{'ⅠⅡⅢ'[i]}</span><span>{names[p]}</span></div>{statuses.map(s=>{const cell=visibleActive.filter(t=>t.status===s&&t.priority===p).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));const key=s+p;return <div key={key} aria-label={`${names[p]} priority, ${names[s]}`} className={`board-cell ${target===key?'drop-target':''}`} onDragOver={e=>{e.preventDefault();setTarget(key);}} onDrop={e=>{e.preventDefault();move(s,p);}}>{cell.map(t=><div key={t.id} draggable onContextMenu={e=>taskContext(e,t)} onDragStart={e=>{setDrag(t.id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',t.id);}} onDragEnd={()=>{setDrag(null);setTarget(null);}} onDragOver={e=>{e.preventDefault();e.stopPropagation();setTarget(t.id);}} onDrop={e=>{e.preventDefault();e.stopPropagation();move(s,p,t.id);}} className={`task-card ${selected===t.id?'selected':''} ${drag===t.id?'dragging':''} ${target===t.id?'insert-before':''} ${s==='done'?'completed':''}`}><div className="card-copy"><button className="card-open" onClick={()=>open(t)}><span className="card-title">{t.title}</span><Due task={t}/></button>{supportsPlanning&&<TaskBadges task={t} groups={groups} onGroup={selectGroup}/>}</div>{tabletLayout&&<button className="tablet-card-actions icon-button" aria-label={`Actions for ${t.title}`} aria-haspopup="menu" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();setCardMenu({x:r.left,y:r.bottom,task:t});}}><MoreHorizontal size={17}/></button>}<button className="card-archive" aria-label={`Archive ${t.title}`} title="Archive task" draggable={false} onClick={e=>{e.stopPropagation();archive(t);}}><Archive size={16}/></button></div>)}<button className="add-task" onClick={()=>begin(s,p)}><Plus size={14}/><span>Add task</span></button></div>;})}</React.Fragment>)}</div><div className="board-footnote"><span>{tabletLayout?'Tap a task to write or change its status and priority.':'Drag to change status or priority. Open a task to write.'}</span><span>Yours, in Markdown <ArrowUpRight size={11}/></span></div></div>}
 </section>
 {selected&&task&&<><div role="separator" aria-label="Resize editor" aria-orientation="vertical" tabIndex={0} className="resize-handle" onPointerDown={resize} onPointerMove={moveResize} onPointerUp={e=>endResize(e,true)} onPointerCancel={e=>endResize(e,false)} onLostPointerCapture={e=>endResize(e,false)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const current=e.currentTarget.nextElementSibling.getBoundingClientRect().width;const n=clampWidth(current+(e.key==='ArrowLeft'?20:-20));if(changedWidth(n,current)){setWidth(n);saveWidth(n);}}}}/><TaskEditor key={selected} ref={editor} task={task} missing={!tasks.some(t=>t.id===selected)} onSaved={saved} groups={groups} onNewGroup={onCreated=>setGroupDialog({onCreated})} onNextOccurrence={showNext} onClose={close} onArchive={archive} onDelete={remove} expanded={expanded} setExpanded={setExpanded}/></>}
 </main>
 <footer className="workspace-footer"><button className="shortcut-trigger" title="Keyboard shortcuts (F1)" onClick={()=>setGuide(true)}><Keyboard size={14}/>Shortcuts<kbd>F1</kbd></button></footer>
 {toast&&<div className="toast" role="status"><CheckCircle2 size={15}/><span>{toast.text}</span>{toast.undo&&<button className="toast-undo" onClick={()=>undoArchive(toast.undo)}>Undo</button>}</div>}
 {cardMenu&&<ContextMenu x={cardMenu.x} y={cardMenu.y} label="Task menu" items={[{id:'open',label:'Open task'},{id:'archive',label:cardMenu.task.archived?'Restore to board':'Archive task'}]} onClose={()=>setCardMenu(null)} onAction={id=>{const t=cardMenu.task;setCardMenu(null);if(id==='archive')archive(t);else open(t);}}/>}
 {groupDialog&&<GroupDialog onCreate={createGroup} group={groupDialog.group} onDelete={deleteGroup} onClose={()=>setGroupDialog(null)}/>}
 {guide&&<ShortcutGuide onClose={()=>setGuide(false)}/>}
 {adding&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setAdding(null);}}><form className="new-task-dialog" onSubmit={create}><div className="dialog-top"><span className="eyebrow">A next step</span><button type="button" className="icon-button" aria-label="Cancel" onClick={()=>setAdding(null)}><X/></button></div><h2>What’s on your mind?</h2><p>{names[adding.priority]} priority · {names[adding.status]}</p><input autoFocus aria-label="New task title" placeholder="Give this task a title…" value={title} onChange={e=>setTitle(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setAdding(null);}}/><div className="dialog-bottom"><span>You can add notes inside.</span><button className="primary-button" disabled={!title.trim()}>Create task<ArrowRight size={15}/></button></div></form></div>}
 </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
