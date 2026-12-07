const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const app=path.resolve(__dirname,'..'),root=path.dirname(app),version=require('../package.json').version;
for(const [alias,target] of [['.runtime','.runtime'],['release','release']])assert.equal(fs.realpathSync(path.join(app,alias)),fs.realpathSync(path.join(root,target)));
for(const filename of ['README.md','Run Dashboard Locally.cmd','Preview Dashboard.cmd',`release/VC-Daily-Dashboard-Setup-${version}-x64.exe`,'release/RELEASE-NOTES.md','docs/USER-GUIDE.md'])assert.ok(fs.existsSync(path.join(root,filename)),filename);
for(const filename of ['README.md','Application/README.md','docs/README.md','docs/USER-GUIDE.md','archive/README.md']){
 const document=path.join(root,filename);
 for(const match of fs.readFileSync(document,'utf8').matchAll(/\]\(([^)]+)\)/g)){
  const target=decodeURIComponent(match[1].replace(/^<|>$/g,'').split('#')[0]);if(!target||/^[a-z]+:/i.test(target))continue;
  assert.ok(fs.existsSync(path.resolve(path.dirname(document),target)),`Broken link in ${filename}: ${target}`);
 }
}
const launcher=fs.readFileSync(path.join(root,'Run Dashboard Locally.cmd'),'utf8');assert.ok(launcher.includes('cd /d "%~dp0Application"'));assert.ok(launcher.includes('%~dp0Application\\node_modules\\electron\\dist\\electron.exe'));
const bootstrap=fs.readFileSync(path.join(app,'node_modules/electron/dist/resources/app/bootstrap.cjs'),'utf8');assert.ok(bootstrap.includes(JSON.stringify(path.join(app,'electron/main.cjs'))),'Electron bootstrap points at the relocated source');
for(const release of [version,'1.0.0','1.1.0']){
 const directory=path.join(root,release===version?'release':`archive/releases/${release}`),filename=`VC-Daily-Dashboard-Setup-${release}-x64.exe`;
 const sum=crypto.createHash('sha256').update(fs.readFileSync(path.join(directory,filename))).digest('hex');assert.ok(fs.readFileSync(path.join(directory,'SHA256SUMS.txt'),'utf8').includes(sum+'  '+filename));
}
assert.deepEqual(fs.readdirSync(path.join(root,'release')).filter(f=>f.endsWith('.exe')),[`VC-Daily-Dashboard-Setup-${version}-x64.exe`]);
console.log('Project layout passed: launchers, bootstrap, internal links, runtime/release directory links, latest-only release and archived installer checksums.');
