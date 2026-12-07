const { spawn } = require('node:child_process');
const path = require('node:path');
let desktop, vite;
async function start() {
  let running=false;
  try { running=(await fetch('http://127.0.0.1:5173')).ok; } catch {}
  if(!running) vite=spawn(process.execPath, [path.resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1'], { stdio: 'inherit' });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch('http://127.0.0.1:5173')).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  desktop = spawn(require('electron'), ['.'], { stdio: 'inherit', env: { ...process.env, DASHBOARD_DEV: '1' } });
  desktop.on('exit', () => { vite?.kill(); process.exit(); });
}
process.on('SIGINT', () => { desktop?.kill(); vite?.kill(); process.exit(); });
start();
