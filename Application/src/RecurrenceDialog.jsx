import {useState} from 'react';
import Dialog from './Dialog';
import {weekdays,localDate,weekdayOf,scheduledDate,suggestTemplate} from './planning.mjs';

export default function RecurrenceDialog({task,onSave,onClose}){
  const [days,setDays]=useState(task.recurrence?.weekdays||[task.due?weekdayOf(task.due):1]);
  const [due,setDue]=useState(task.due||scheduledDate([1],localDate(),true));
  const [template,setTemplate]=useState(task.recurrence?.template??suggestTemplate(task.body));
  const [error,setError]=useState('');
  const toggle=day=>{
    const next=days.includes(day)?days.filter(d=>d!==day):[...days,day];setDays(next);setError('');
    if(next.length&&due&&!next.includes(weekdayOf(due)))setDue(scheduledDate(next,due,true));
  };
  const save=e=>{
    e.preventDefault();if(!days.length){setError('Choose at least one weekday.');return;}
    if(!days.includes(weekdayOf(due))){setError('Choose a deadline on one of the selected weekdays.');return;}
    onSave({due,recurrence:{frequency:'weekly',weekdays:days,template}});
  };
  return <Dialog title="Repeat weekly" onClose={onClose} className="repeat-dialog"><form onSubmit={save} className="repeat-form">
    <p className="dialog-intro">Moving this task to Done prepares its next occurrence. The finished task keeps its notes and checklist.</p>
    <fieldset><legend>Repeat on</legend><div className="weekday-picker">{weekdays.map(day=><button type="button" key={day.day} aria-label={day.name} aria-pressed={days.includes(day.day)} onClick={()=>toggle(day.day)}>{day.short}</button>)}</div></fieldset>
    <label>Current occurrence deadline<input data-autofocus type="date" aria-label="Current occurrence deadline" required value={due} onChange={e=>setDue(e.target.value)}/></label>
    <label>Starting content for each new occurrence<textarea aria-label="Recurring task starting content" rows={7} value={template} onChange={e=>setTemplate(e.target.value)} placeholder={'- [ ] Review upcoming meetings\n- [ ] Prepare next actions'}/></label>
    <p className="planning-help">Keep reusable instructions here. New checkboxes start unchecked; notes written in the finished task are kept there. Late completion skips missed dates and keeps the chosen weekdays.</p>
    {error&&<p className="planning-error" role="alert">{error}</p>}
    <div className="repeat-actions">{task.recurrence&&<button type="button" className="text-button" onClick={()=>onSave({recurrence:null})}>Stop repeating</button>}<button type="button" className="text-button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit">Save repeat settings</button></div>
  </form></Dialog>;
}
