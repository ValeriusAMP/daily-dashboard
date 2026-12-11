import {useState} from 'react';
import Dialog from './Dialog';

export default function GroupDialog({onCreate,onClose,group,onDelete}){
  const [name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const submit=async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{if(group)await onDelete(group.id);else await onCreate(name);}catch(e){setError(e.message);}finally{setBusy(false);}};
  return <Dialog title={group?'Delete group?':'New group'} onClose={()=>{if(!busy)onClose();}}><form className="repeat-form" onSubmit={submit}>
    {group?<p className="dialog-intro">Delete <strong>{group.name}</strong>? Its active, archived, and Recovery tasks will move to <strong>No group</strong>. No tasks will be deleted.</p>:<>
    <p className="dialog-intro">Group related tasks while keeping each card free to move. The group stays available when its tasks are archived.</p>
    <label>Group name<input data-autofocus aria-label="Group name" maxLength={80} required value={name} onChange={e=>setName(e.target.value)} placeholder="Stakeholder Engagement"/></label></>}
    {error&&<p className="planning-error" role="alert">{error}</p>}
    <div className="insert-actions"><button type="button" className="text-button" onClick={onClose} disabled={busy} data-autofocus={group?true:undefined}>Cancel</button><button className="primary-button" type="submit" disabled={busy||(!group&&!name.trim())}>{group?(busy?'Deleting…':'Delete group'):(busy?'Creating…':'Create group')}</button></div>
  </form></Dialog>;
}
