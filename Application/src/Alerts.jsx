import {useEffect,useRef,useState} from 'react';
import {Bell,Check,Plus} from 'lucide-react';
import {call} from './api';
import Dialog from './Dialog';
import DateParts from './DateParts';
import {alertStatus,finishAlert,localAlertDate,normalizeAlert} from './alerts.mjs';
import './alerts.css';

const labels = {overdue:'Overdue',today:'Due today',upcoming:'Upcoming'};
const order = {today:0,overdue:1,upcoming:2};
const byDate = (a,b) => a.date.localeCompare(b.date);
const dateLabel = date => <time dateTime={date}><DateParts date={date} year/></time>;

export default function Alerts() {
  const [items,setItems] = useState(null), [today,setToday] = useState(localAlertDate);
  const [panel,setPanel] = useState(null), [form,setForm] = useState(null);
  const [fromManage,setFromManage] = useState(false), [error,setError] = useState('');
  const [busy,setBusy] = useState(false), [confirm,setConfirm] = useState(null);
  const saving = useRef(false);
  const newButton = useRef(null), manageButton = useRef(null);
  const scrollArea = useRef(null);
  const [moreToRight,setMoreToRight] = useState(false);
  useEffect(() => {
    let mounted = true;
    call('listAlerts').then(value => {if(mounted)setItems(value);})
      .catch(e => {if(mounted)setError(`Could not load reminders: ${e.message}`);});
    const update = () => setToday(localAlertDate());
    const timer = setInterval(update, 30_000);
    window.addEventListener('focus',update);
    document.addEventListener('visibilitychange',update);
    return () => {mounted=false;clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);};
  },[]);
  const visible = (items ?? []).map(item => ({...item,status:alertStatus(item,today)}))
    .filter(item => item.status).sort((a,b) => order[a.status]-order[b.status] || byDate(a,b));
  useEffect(() => {
    const area = scrollArea.current;
    if (!visible.length || !area) {setMoreToRight(false);return;}
    const updateEdge = () => setMoreToRight(area.scrollWidth-area.clientWidth-area.scrollLeft>1);
    const wheel = event => {
      if (event.defaultPrevented || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX)>=Math.abs(event.deltaY)) return;
      const max = area.scrollWidth-area.clientWidth;
      const scale = event.deltaMode===1?16:event.deltaMode===2?area.clientWidth:1;
      const next = Math.max(0,Math.min(max,area.scrollLeft+event.deltaY*scale));
      if (Math.abs(next-area.scrollLeft)<1) return;
      event.preventDefault();
      area.scrollLeft=next;
    };
    const observer = new ResizeObserver(updateEdge);
    observer.observe(area);
    observer.observe(area.firstElementChild);
    area.addEventListener('scroll',updateEdge,{passive:true});
    area.addEventListener('wheel',wheel,{passive:false});
    updateEdge();
    return () => {observer.disconnect();area.removeEventListener('scroll',updateEdge);area.removeEventListener('wheel',wheel);};
  },[visible.length]);
  const dismiss = () => {
    if(saving.current)return;
    setPanel(panel==='form' && fromManage?'manage':null);
    setError('');setConfirm(null);
    if(panel!=='form' || !fromManage) (panel==='manage'?manageButton:newButton).current?.focus();
  };
  const openForm = (item, managed = false) => {
    setError('');setConfirm(null);setFromManage(managed);
    setForm(item ?? {title:'',date:localAlertDate(),monthly:false,leadDays:''});setPanel('form');
  };
  const change = (key,value) => setForm(old => ({...old,[key]:value}));
  const persist = async (next,after) => {
    if(saving.current)return;
    saving.current=true;setBusy(true);setError('');
    try {setItems(await call('saveAlerts',next));after?.();}
    catch(e){setError(`Could not save reminders: ${e.message}`);}
    finally{saving.current=false;setBusy(false);}
  };
  const submit = e => {
    e.preventDefault();
    try {
      const previous=items.find(item => item.id===form.id);
      const item = {...normalizeAlert(form,previous),id:previous?.id ?? crypto.randomUUID()};
      persist(previous?items.map(old => old.id===item.id?item:old):[...items,item],() => {
        setPanel(fromManage?'manage':null);
        if(!fromManage)newButton.current?.focus();
      });
    } catch(e){setError(e.message);}
  };
  const done = id => {
    const next = items.flatMap(item => item.id===id ? (finishAlert(item,localAlertDate()) ?? []) : item);
    persist(next,() => newButton.current?.focus());
  };
  const errorMessage = error && <p className="alerts-error" role="alert">{error}</p>;
  const title = panel==='manage'?'Manage reminders':form?.id?'Edit reminder':'New reminder';

  return <section className={`dashboard-alerts${visible.length?' has-alerts':''}`} aria-label="Alerts">
    <button ref={manageButton} className="icon-button alert-tool" title={visible.length?`Manage reminders (${visible.length} visible)`:'Manage reminders'} aria-label="Manage reminders" disabled={!items} onClick={() => {setPanel('manage');setError('');}}><Bell size={15} aria-hidden="true"/>{visible.length>0 && <span aria-hidden="true">{visible.length}</span>}</button>
    <button ref={newButton} className="icon-button alert-tool" title="New reminder" aria-label="New reminder" disabled={!items} onClick={() => openForm()}><Plus size={15} aria-hidden="true"/></button>
    {!panel && errorMessage}
    <div ref={scrollArea} className={visible.length?'alerts-scroll':undefined} data-more-right={visible.length>0 && moreToRight?true:undefined} role={visible.length?'region':undefined} aria-label={visible.length?'Visible reminders':undefined} aria-live="polite">
      {visible.length>0 && <ul className="alerts-list">{visible.map(item => <li key={item.id} className={`alert-card alert-${item.status}`}>
        <Bell size={15} className="alert-bell" aria-hidden="true"/>
        <div className="alert-copy"><strong title={item.title}>{item.title}</strong><span className="alert-state"><span>{labels[item.status]}</span> · {dateLabel(item.date)}</span></div>
        <button className="icon-button alert-done" title="Done" disabled={busy} aria-label={`Mark ${item.title} done`} onClick={() => done(item.id)}><Check size={15} aria-hidden="true"/></button>
      </li>)}</ul>}
    </div>
    {panel && <Dialog key={panel} title={title} onClose={dismiss} className="repeat-dialog alert-dialog">
      {panel==='manage' ? <>
        {items.length===0?<p>No reminders scheduled.</p>:<ul className="alerts-manage">{[...items].sort(byDate).map(item => <li key={item.id}>
          <div><strong>{item.title}</strong><span>{dateLabel(item.date)}{item.monthly?` · Monthly on day ${item.day}`:''}{item.leadDays?` · ${item.leadDays} days ahead`:''}</span></div>
          <div className="alerts-actions"><button className="text-button" disabled={busy} aria-label={`Edit ${item.title}`} onClick={() => openForm(item,true)}>Edit</button>
          <button className="text-button" disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => setConfirm(item.id)}>Delete</button></div>
          {confirm===item.id && <div className="alerts-confirm"><span>Remove this reminder{item.monthly?' and stop it repeating':''}?</span><button className="text-button" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button><button className="text-button" disabled={busy} onClick={() => persist(items.filter(old => old.id!==item.id),() => setConfirm(null))}>Delete reminder</button></div>}
        </li>)}</ul>}
        {errorMessage}
        <button className="primary-button" data-autofocus disabled={busy} onClick={() => openForm(null,true)}><Plus size={15} aria-hidden="true"/> New reminder</button>
      </> : <form className="repeat-form alerts-form" onSubmit={submit}>
        <label>Name<input required data-autofocus value={form.title} onChange={e => change('title',e.target.value)}/></label>
        <label>Date<input type="date" required value={form.date} onChange={e => change('date',e.target.value)}/></label>
        <label className="alert-repeat"><input type="checkbox" checked={form.monthly} onChange={e => change('monthly',e.target.checked)}/> Repeat monthly</label>
        {form.monthly && <p>Repeats on day {items.find(item => item.id===form.id && item.monthly && item.date===form.date)?.day ?? (Number(form.date.slice(-2)) || 'selected')}, or the last day of a shorter month.</p>}
        <label>Days to show in advance<input type="number" min="0" step="1" placeholder="0" value={form.leadDays} onChange={e => change('leadDays',e.target.value)}/></label>
        <p>Leave blank to show it on the day. Alerts appear only in the dashboard.</p>
        {errorMessage}
        <div className="alerts-actions"><button className="text-button" type="button" disabled={busy} onClick={dismiss}>Cancel</button><button className="primary-button" disabled={busy}>Save reminder</button></div>
      </form>}
    </Dialog>}
  </section>;
}
