const fs = require('node:fs/promises');
const {randomUUID} = require('node:crypto');

function checkAlerts(alerts) {
  if (!Array.isArray(alerts) || alerts.some(alert => !alert ||
      typeof alert.id !== 'string' || typeof alert.title !== 'string' ||
      typeof alert.date !== 'string' || typeof alert.monthly !== 'boolean' ||
      !Number.isSafeInteger(alert.leadDays) || alert.leadDays < 0 ||
      (alert.monthly && (!Number.isInteger(alert.day) || alert.day < 1 || alert.day > 31)))) {
    throw Error('Invalid reminders data.');
  }
  return alerts;
}

async function readAlerts(file) {
  try { return checkAlerts(JSON.parse(await fs.readFile(file, 'utf8'))); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}

async function writeAlerts(file, alerts) {
  const content = JSON.stringify(checkAlerts(alerts), null, 2) + '\n';
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, content, {mode:0o600});
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, {force:true}).catch(() => {});
    throw error;
  }
  return alerts;
}

module.exports = {readAlerts, writeAlerts};
