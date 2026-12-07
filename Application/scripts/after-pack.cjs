const fs=require('node:fs/promises');
const path=require('node:path');

module.exports=async context=>{
 // The locally reused Electron distribution may contain development crash logs.
 // They are not application resources and must not go into the installer.
 await fs.rm(path.join(context.appOutDir,'debug.log'),{force:true});
 // A source checkout may opt into the stock-runtime local development entry.
 // It is specific to that checkout and must never accompany a release build.
 const localEntry=path.resolve(context.appOutDir,'resources','app');
 const output=path.resolve(context.appOutDir);
 if(!localEntry.startsWith(output+path.sep))throw Error('Invalid local-entry cleanup path');
 try{
  const pkg=JSON.parse(await fs.readFile(path.join(localEntry,'package.json'),'utf8'));
  if(pkg.name==='vc-dashboard-local-development-runtime')await fs.rm(localEntry,{recursive:true,force:true});
 }catch(error){if(error.code!=='ENOENT')throw error;}
};
