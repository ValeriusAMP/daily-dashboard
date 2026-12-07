import {Repeat2} from 'lucide-react';
import {repeatLabel} from './planning.mjs';

export default function TaskBadges({task,groups,onGroup}){
  const group=groups.find(g=>g.id===task.group_id);
  if(!group&&!task.recurrence)return null;
  return <div className="task-badges">{group&&<button type="button" className="group-badge" title={`Show ${group.name}`} draggable={false} onClick={e=>{e.stopPropagation();onGroup(group.id);}}><span className="group-badge-dot"/><span className="group-badge-name">{group.name}</span></button>}{task.recurrence&&<span className="repeat-badge" title={task.recurrence_next_id?'Next occurrence already prepared':repeatLabel(task.recurrence)}><Repeat2 size={11}/><span>{task.recurrence_next_id?'Repeated':repeatLabel(task.recurrence)}</span></span>}</div>;
}
