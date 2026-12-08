const DAY = 86_400_000;
const iso = time => new Date(time).toISOString().slice(0, 10);
const utc = date => Date.parse(`${date}T00:00:00Z`);

export function localAlertDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
}

export function normalizeAlert(input, previous) {
  const title = input.title.trim();
  const {date, monthly} = input;
  const leadDays = Number(input.leadDays ?? 0);
  if (!title) throw Error('Enter a reminder name.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(utc(date)) || iso(utc(date)) !== date) {
    throw Error('Choose a valid reminder date.');
  }
  if (!Number.isSafeInteger(leadDays) || leadDays < 0) throw Error('Enter a whole number of days, zero or greater.');
  const day = monthly ? (previous?.monthly && previous.date === date ? previous.day : Number(date.slice(-2))) : null;
  return {title, date, monthly, leadDays, day};
}

export function alertStatus(alert, today) {
  if (alert.date < today) return 'overdue';
  if (alert.date === today) return 'today';
  return (utc(alert.date) - utc(today)) / DAY <= alert.leadDays ? 'upcoming' : null;
}

function monthlyDate(from, offset, day) {
  const date = new Date(utc(from));
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return iso(date);
}

export function finishAlert(alert, today) {
  if (!alert.monthly) return null;
  const next = monthlyDate(alert.date, 1, alert.day);
  if (next > today) return {...alert, date:next};
  // Keep the original calendar day; don't replay a backlog of old occurrences.
  const date = monthlyDate(today, 0, alert.day);
  return {...alert, date:date > today ? date : monthlyDate(today, 1, alert.day)};
}
