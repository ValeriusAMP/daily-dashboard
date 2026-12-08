const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

test('desktop reminder storage persists independently of the task folder', async t => {
  const folder = await fs.mkdtemp(path.join(process.env.TMPDIR || os.tmpdir(), 'dashboard-alerts-'));
  t.after(() => fs.rm(folder, {recursive:true, force:true}));
  const {readAlerts, writeAlerts} = require('../electron/alert-store.cjs');
  const file = path.join(folder, 'alerts.json');
  assert.deepEqual(await readAlerts(file), []);
  const alerts = [{id:'example',title:'Send document',date:'2027-01-20',monthly:true,leadDays:0,day:20}];
  await writeAlerts(file, alerts);
  assert.deepEqual(await readAlerts(file), alerts);
  await assert.rejects(writeAlerts(file, {}));
  assert.deepEqual(await readAlerts(file), alerts);
  await writeAlerts(file, []);
  assert.deepEqual(await readAlerts(file), []);
});
