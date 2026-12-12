import repository from '../../electron/repository.cjs';
import {archiveFilename} from '../../electron/archive-format.mjs';
import {unwrap} from './node-shims.mjs';

const native=window.DashboardNative;
const workspace='/Tablet workspace';
let ready;
const repo=()=>ready ??= new repository.Repository(workspace).init().catch(error=>{ready=null;throw error;});
let closeHandler,backHandler,backPending=false;
let responseId=0;
const pending=new Map();
window.dashboardNativeResult=(id,result)=>{const resolve=pending.get(id);if(resolve){pending.delete(id);resolve(result);}};
window.dashboardBeforeBack=async()=>{
  if(backPending)return;
  backPending=true;
  try{const handle=backHandler||closeHandler;if(!handle||await handle())native.finishActivity();}
  catch{ /* leave the unsaved editor open */ }
  finally{backPending=false;}
};
window.dashboardSaveOnPause=()=>{closeHandler?.().catch(()=>{});};
function picker(kind,name,content='') {
  const id=++responseId;
  return new Promise((resolve,reject)=>{
    pending.set(id,result=>{try {resolve(unwrap(result));}catch(error){reject(error);}});
    try{native.picker(id,kind,name,content);}catch(error){pending.delete(id);reject(error);}
  });
}
const actions={
  pinLogo(logo){return picker('pinLogo','',logo);},
  refreshLogo(logo){return picker('refreshLogo','',logo||'');},
  async list(...args){return (await repo()).list(...args);},
  async choose(){const chosen=await picker('workspace','');if(!chosen)return null;ready=null;return actions.list();},
  async settings(...args){return (await repo()).settings(...args);},
  async create(...args){return (await repo()).create(...args);},
  async update(...args){return (await repo()).update(...args);},
  async createGroup(...args){return (await repo()).createGroup(...args);},
  async deleteGroup(...args){return (await repo()).deleteGroup(...args);},
  async remove(...args){return (await repo()).remove(...args);},
  async restore(...args){return (await repo()).restore(...args);},
  listAlerts(){return unwrap(native.action('listAlerts',''));},
  saveAlerts(items){return unwrap(native.action('saveAlerts',JSON.stringify(items)));},
  clipboardRead(){return unwrap(native.action('clipboardRead',''));},
  clipboardWrite(text){return unwrap(native.action('clipboardWrite',text));},
  openLink(url){return unwrap(native.action('openLink',url));},
  checkUpdates(){return {mode:'offline'};},
  openUpdatePage(){return actions.openLink('https://github.com/ValeriusAMP/daily-dashboard/releases');},
  reveal(){return picker('reveal','');},
  async exportArchive(){
    const r=await repo();
    // Android's document picker verifies the saved bytes before any task is cleared.
    const filename=archiveFilename();
    const listing=await r.list();
    if(listing.issues.length)throw Error('Resolve the reported file issues before exporting the archive.');
    const snapshot=listing.tasks.filter(item=>item.archived);
    if(!snapshot.length)return {exportedCount:0,clearedCount:0};
    const {archiveDocument}=await import('../../electron/archive-format.mjs');
    const {filesystem,cryptoShim}=await import('./node-shims.mjs');
    const tasks=await Promise.all(snapshot.map(async item=>{
      const markdown=await filesystem.readFile(`${workspace}/tasks/${item.filename}`,'utf8');
      if(cryptoShim.createHash('sha256').update(markdown).digest('hex')!==item.revision)throw Error('An archived task changed. Please retry the export.');
      return {...item,markdown};
    }));
    const content=JSON.stringify(archiveDocument(tasks,'android-markdown'),null,2)+'\n';
    const saved=await picker('export',filename,content);
    if(!saved)return null;
    // Repository removes only documents still at the revisions the user saved.
    return r.run(async()=>{
      let clearedCount=0;
      for(const item of snapshot){
        try{
          const found=await r._find(item.id);
          if(found.task.revision!==item.revision || !found.task.archived)continue;
          await filesystem.rename(found.file,`${workspace}/.dashboard/trash/${crypto.randomUUID()}--${item.filename}`);
          clearedCount++;
        }catch{ /* the verified export is still valid */ }
      }
      return {path:saved,exportedCount:snapshot.length,clearedCount,retainedCount:snapshot.length-clearedCount};
    });
  }
};
window.dashboard={platform:'android',onBeforeClose(fn){closeHandler=fn;return ()=>{closeHandler=null;};},onBack(fn){backHandler=fn;return ()=>{backHandler=null;};},async call(action,...args){
  try {if(!Object.prototype.hasOwnProperty.call(actions,action))throw Error('Unknown operation');return {value:await actions[action](...args)};}
  catch(error){return {error:error.message,code:error.code};}
}};
