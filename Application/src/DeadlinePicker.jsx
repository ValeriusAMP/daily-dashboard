import {useId, useLayoutEffect, useRef, useState} from 'react';
import {CalendarDays, ChevronLeft, ChevronRight} from 'lucide-react';
import Dialog from './Dialog';
import {validDate} from './planning.mjs';
import './deadline-picker.css';

// Calendar math uses UTC date parts, but Today is the user's local calendar day.
const dateFormat = {calendar: 'gregory', timeZone: 'UTC'};
const dayLabel = new Intl.DateTimeFormat(undefined, {...dateFormat, dateStyle: 'full'});
const monthLabel = new Intl.DateTimeFormat(undefined, {...dateFormat, month: 'long', year: 'numeric'});
const weekdayLabel = new Intl.DateTimeFormat(undefined, {...dateFormat, weekday: 'short'});

function calendarDate(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}

const dateKey = date => date.toISOString().slice(0, 10);
const firstOfMonth = (date, offset = 0) => calendarDate(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);
const addDays = (date, offset) => calendarDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + offset);
const supported = date => date.getUTCFullYear() >= 0 && date.getUTCFullYear() <= 9999;
function shiftMonth(date, offset) {
  const month = firstOfMonth(date, offset);
  const last = addDays(firstOfMonth(month, 1), -1).getUTCDate();
  return addDays(month, Math.min(date.getUTCDate(), last) - 1);
}

export default function DeadlinePicker({value, onChange}) {
  const [open, setOpen] = useState(false);
  const selected = validDate(value) ? new Date(value) : null;
  const close = () => setOpen(false);
  return <div className="tablet-deadline-property">
    <span>Deadline</span>
    <button type="button" className="tablet-deadline-trigger"
      aria-label={`Deadline: ${selected ? dayLabel.format(selected) : 'No deadline'}`}
      aria-haspopup="dialog" aria-expanded={open}
      onClick={event => {event.currentTarget.focus(); setOpen(true);}}>
      <CalendarDays size={16} aria-hidden="true"/>
      <span>{selected ? value : 'Set deadline'}</span>
    </button>
    {open && <DeadlineCalendar selected={selected} onClose={close} onSelect={due => {onChange(due); close();}}/>}
  </div>;
}

function DeadlineCalendar({selected, onClose, onSelect}) {
  const [today] = useState(() => {
    const now = new Date();
    return calendarDate(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [activeDay, setActiveDay] = useState(selected || today);
  const activeButton = useRef(null);
  const moveFocus = useRef(false);
  const headingId = useId();
  const month = firstOfMonth(activeDay);
  const lastOfMonth = addDays(firstOfMonth(month, 1), -1);
  const weekStart = addDays(month, -month.getUTCDay());
  const weeks = [];
  for (let week = weekStart; week <= lastOfMonth; week = addDays(week, 7)) {
    weeks.push(Array.from({length: 7}, (_, day) => addDays(week, day)));
  }
  const previous = shiftMonth(activeDay, -1);
  const next = shiftMonth(activeDay, 1);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false;
      activeButton.current?.focus();
    }
  }, [activeDay]);

  function onDayKey(event, date) {
    let target;
    switch (event.key) {
      case 'ArrowLeft': target = addDays(date, -1); break;
      case 'ArrowRight': target = addDays(date, 1); break;
      case 'ArrowUp': target = addDays(date, -7); break;
      case 'ArrowDown': target = addDays(date, 7); break;
      case 'Home': target = addDays(date, -date.getUTCDay()); break;
      case 'End': target = addDays(date, 6 - date.getUTCDay()); break;
      case 'PageUp': target = shiftMonth(date, event.shiftKey ? -12 : -1); break;
      case 'PageDown': target = shiftMonth(date, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (supported(target) && target.getTime() !== date.getTime()) {
      moveFocus.current = true;
      setActiveDay(target);
    }
  }

  return <Dialog title="Choose deadline" className="tablet-deadline-dialog" onClose={onClose}>
    <div className="tablet-deadline-month">
      <button type="button" aria-label="Previous month" aria-disabled={!supported(previous)} onClick={() => {if (supported(previous)) setActiveDay(previous);}}><ChevronLeft size={20}/></button>
      <h3 id={headingId} aria-live="polite">{monthLabel.format(month)}</h3>
      <button type="button" aria-label="Next month" aria-disabled={!supported(next)} onClick={() => {if (supported(next)) setActiveDay(next);}}><ChevronRight size={20}/></button>
    </div>
    <div role="grid" aria-labelledby={headingId} className="tablet-deadline-grid">
      <div role="row">
        {weeks[0].map(date => <span role="columnheader" key={date.getUTCDay()}>{weekdayLabel.format(date)}</span>)}
      </div>
      {weeks.map(week => <div role="row" key={week[0].getTime()}>
        {week.map(date => {
          if (date.getUTCMonth() !== month.getUTCMonth()) return <span role="gridcell" key={date.getTime()}/>;
          const isSelected = date.getTime() === selected?.getTime();
          const isActive = date.getTime() === activeDay.getTime();
          return <div role="gridcell" aria-selected={isSelected} key={date.getTime()}>
            <button type="button" aria-label={dayLabel.format(date)} tabIndex={isActive ? 0 : -1}
              ref={isActive ? activeButton : null} onKeyDown={event => onDayKey(event, date)}
              aria-current={date.getTime() === today.getTime() ? 'date' : undefined}
              data-autofocus={isActive ? '' : undefined}
              onClick={() => onSelect(dateKey(date))}>{date.getUTCDate()}</button>
          </div>;
        })}
      </div>)}
    </div>
    <div className="tablet-deadline-actions">
      <button type="button" disabled={!selected} onClick={() => onSelect('')}>Clear deadline</button>
      <button type="button" onClick={() => onSelect(dateKey(today))}>Today</button>
    </div>
  </Dialog>;
}
