import {useRef,useState} from 'react';
import {Pencil,Check} from 'lucide-react';
import './headline.css';

const storageKey='vc-dashboard-headline';
const defaultHeadline='Make room for progress.';
function readHeadline(){
 try{return localStorage.getItem(storageKey)?.trim()||defaultHeadline;}
 catch{return defaultHeadline;}
}

export default function WorkspaceHeadline(){
 const [headline,setHeadline]=useState(readHeadline),[editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[error,setError]=useState('');
 const trigger=useRef();
 const finish=()=>{setEditing(false);requestAnimationFrame(()=>trigger.current?.focus());};
 const save=e=>{
  e.preventDefault();const next=draft.trim();if(!next)return;
  try{localStorage.setItem(storageKey,next);setHeadline(next);finish();}
  catch{setError('Could not save your headline. Please try again.');}
 };
 return <div className="workspace-headline">
  {editing?<form className="headline-form" onSubmit={save} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();finish();}}}>
   <h1><input autoFocus aria-label="Workspace headline" value={draft} onFocus={e=>e.target.select()} onChange={e=>{setDraft(e.target.value);setError('');}} aria-invalid={!!error} aria-describedby={error?'headline-error':undefined}/></h1>
   <div className="headline-actions"><button className="headline-save" type="submit" disabled={!draft.trim()}><Check size={13}/>Save</button><button className="text-button" type="button" onClick={finish}>Cancel</button></div>
   {error&&<p id="headline-error" className="headline-error" role="alert">{error}</p>}
  </form>:<h1><button ref={trigger} className="headline-trigger" title="Edit workspace headline" onClick={()=>{setDraft(headline);setError('');setEditing(true);}}>{headline}<Pencil size={13} aria-hidden="true"/></button></h1>}
 </div>;
}
