const {randomUUID}=require('node:crypto');

module.exports=function installCloseGuard(win,ipcMain,dialog){
 let allowClose=false,discard=false,pending=null,timer;
 const reset=()=>{clearTimeout(timer);pending=null;};
 const finish=()=>{reset();allowClose=true;win.close();};
 const confirmDiscard=async id=>{
  clearTimeout(timer);
  try{
   const {response}=await dialog.showMessageBox(win,{type:'warning',title:'Your changes are not saved',message:'The app could not finish saving your changes.',detail:'Keep editing to retry or copy your draft. Closing anyway will discard unsaved changes.',buttons:['Keep editing','Close without saving'],defaultId:0,cancelId:0});
   if(pending!==id||win.isDestroyed())return;
   if(response===1){discard=true;finish();}else reset();
  }catch{reset();}
 };
 const reply=(event,id,ready)=>{
  if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||id!==pending)return;
  if(ready===true)finish();else confirmDiscard(id);
 };
 ipcMain.on('dashboard:close-result',reply);
 win.on('close',event=>{
  if(allowClose)return;
  event.preventDefault();if(pending)return;
  const id=randomUUID();pending=id;
  timer=setTimeout(()=>{
   if(pending!==id||win.isDestroyed())return;
   confirmDiscard(id);
  },10000);
  win.webContents.send('dashboard:before-close',id);
 });
 win.on('closed',()=>{reset();ipcMain.removeListener('dashboard:close-result',reply);});
 return {shouldDiscard:()=>discard};
};
