const {test} = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../src/alerts.mjs');
const base = {title:'Send tax document', date:'2027-01-20', monthly:false, leadDays:0};

test('one-time reminder is hidden until due by default and then becomes overdue', async () => {
  const {alertStatus, finishAlert} = await load();
  assert.equal(alertStatus(base, '2027-01-19'), null);
  assert.equal(alertStatus(base, '2027-01-20'), 'today');
  assert.equal(alertStatus(base, '2027-01-22'), 'overdue');
  assert.equal(finishAlert(base, '2027-01-22'), null);
});

test('lead time crosses a month boundary without moving the due date', async () => {
  const {alertStatus} = await load();
  const reminder = {...base,date:'2027-02-02',leadDays:4};
  assert.equal(alertStatus(reminder, '2027-01-28'), null);
  assert.equal(alertStatus(reminder, '2027-01-29'), 'upcoming');
  assert.equal(alertStatus(reminder, '2027-02-02'), 'today');
  assert.equal(alertStatus(reminder, '2027-02-03'), 'overdue');
});

test('monthly completion skips missed months and keeps a single next occurrence', async () => {
  const {finishAlert} = await load();
  const reminder = {...base,monthly:true,day:20};
  assert.equal(finishAlert(reminder, '2027-04-19').date, '2027-04-20');
  assert.equal(finishAlert(reminder, '2027-04-20').date, '2027-05-20');
  assert.equal(finishAlert(reminder, '2027-01-18').date, '2027-02-20');
});

test('monthly dates clamp in February and return to the original day', async () => {
  const {finishAlert} = await load();
  const reminder = {...base,date:'2028-01-31',monthly:true,day:31};
  const next = finishAlert(reminder, '2028-01-31');
  assert.equal(next.date, '2028-02-29');
  assert.equal(finishAlert(next, '2028-02-29').date, '2028-03-31');
  assert.equal(finishAlert({...reminder,date:'2027-12-31'}, '2027-12-31').date, '2028-01-31');
});

test('editing a title keeps the monthly calendar day after a short month', async () => {
  const {normalizeAlert} = await load();
  const previous = {...base,date:'2027-02-28',monthly:true,day:31};
  assert.equal(normalizeAlert({...previous,title:'New title'}, previous).day, 31);
  assert.equal(normalizeAlert({...previous,date:'2027-03-21'}, previous).day, 21);
});

test('invalid inputs are rejected and blank lead time is zero', async () => {
  const {normalizeAlert} = await load();
  assert.equal(normalizeAlert({...base,leadDays:''}).leadDays, 0);
  for (const change of [{title:' '},{date:'2027-02-29'},{leadDays:-1},{leadDays:1.5},{leadDays:'abc'}]) {
    assert.throws(() => normalizeAlert({...base,...change}));
  }
});
