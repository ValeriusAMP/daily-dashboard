const fs=require('node:fs/promises');
const path=require('node:path');
const {Repository}=require('../electron/repository.cjs');

(async()=>{
 const root=process.cwd(),stock=process.argv.includes('--stock'),buildRoot=path.join(root,process.argv.includes('--staging')?'.runtime/v1-final':'release'),stamp=Date.now().toString(),qa=path.join(root,'.runtime',`native-qa-${stamp}`),runtime=path.join(qa,'runtime'),profile=path.join(qa,'profile'),vault=path.join(qa,'vault');
 const repo=await new Repository(vault).init();
 await repo.create({title:'Native acceptance task',status:'doing',priority:'high',body:'## Native Markdown\n\n- [ ] Parent\n  - [ ] Child\n\nNotes saved on disk.\n'});
 await fs.mkdir(profile,{recursive:true});await fs.writeFile(path.join(profile,'workspace.json'),JSON.stringify({folder:vault}));
 async function linkDir(source,destination){
  await fs.mkdir(destination,{recursive:true});
  for(const entry of await fs.readdir(source,{withFileTypes:true})){
   const a=path.join(source,entry.name),b=path.join(destination,entry.name);
   if(entry.isDirectory()){if(entry.name!=='app')await linkDir(a,b);}
   else if(entry.name!=='app.asar'&&entry.name!=='debug.log')await fs.link(a,b);
  }
 }
 await linkDir(stock?path.dirname(require('electron')):path.join(buildRoot,'win-unpacked'),runtime);
 const appDir=path.join(runtime,'resources/app');await fs.mkdir(appDir,{recursive:true});
 await fs.writeFile(path.join(appDir,'package.json'),JSON.stringify({name:'vc-dashboard-native-qa',version:require('../package.json').version,main:'main.cjs'}));
 const main=`const {app,dialog,BrowserWindow}=require('electron');const fs=require('node:fs');
app.commandLine.appendSwitch('remote-debugging-port','9227');
process.env.DASHBOARD_DATA=${JSON.stringify(profile)};process.env.DASHBOARD_DEV='0';
// File/dialog choices below belong only to this isolated automated fixture.
const exportPath=${JSON.stringify(path.join(qa,'archive.json'))};
const saveDialog=dialog.showSaveDialog.bind(dialog);
dialog.showSaveDialog=async(...args)=>fs.existsSync(${JSON.stringify(path.join(qa,'native-dialog.flag'))})?saveDialog(...args):({canceled:false,filePath:exportPath});
require(${JSON.stringify(path.join(buildRoot,'win-unpacked/resources/app.asar/electron/main.cjs'))});
app.whenReady().then(()=>{setInterval(()=>{try{fs.writeFileSync(${JSON.stringify(path.join(qa,'metrics.json'))},JSON.stringify(app.getAppMetrics(),null,2));}catch{}},2000).unref();});
fs.watch(${JSON.stringify(qa)},{persistent:false},(_event,file)=>{if(file==='close-request'&&fs.existsSync(${JSON.stringify(path.join(qa,'close-request'))})){fs.unlinkSync(${JSON.stringify(path.join(qa,'close-request'))});BrowserWindow.getAllWindows().forEach(win=>win.close());}});
`;
 await fs.writeFile(path.join(appDir,'main.cjs'),main);
 const info={qa,runtime,profile,vault,exe:path.join(runtime,stock?'electron.exe':'VC Daily Dashboard.exe'),exportPath:path.join(qa,'archive.json'),port:9227,stock};
 await fs.writeFile('.runtime/native-qa-current.json',JSON.stringify(info,null,2));console.log(JSON.stringify(info));
})().catch(e=>{console.error(e);process.exit(1);});
