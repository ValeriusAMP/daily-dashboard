import {useState} from 'react';
import Dialog from './Dialog';

export default function GroupDialog({onCreate,onClose}){
  const [name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const submit=async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{await onCreate(name);}catch(e){setError(e.message);}finally{setBusy(false);}};
  return <Dialog title="New group" onClose={()=>{if(!busy)onClose();}}><form className="repeat-form" onSubmit={submit}>
    <p className="dialog-intro">Group related tasks while keeping each card free to move. The group stays available when its tasks are archived.</p>
    <label>Group name<input data-autofocus aria-label="Group name" maxLength={80} required value={name} onChange={e=>setName(e.target.value)} placeholder="Stakeholder Engagement"/></label>
    {error&&<p className="planning-error" role="alert">{error}</p>}
    <div className="insert-actions"><button type="button" className="text-button" onClick={onClose} disabled={busy}>Cancel</button><button className="primary-button" type="submit" disabled={busy||!name.trim()}>{busy?'Creating…':'Create group'}</button></div>
  </form></Dialog>;
}
