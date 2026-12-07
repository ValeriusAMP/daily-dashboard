const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dashboard', {
 call: (action, ...args) => ipcRenderer.invoke('dashboard', action, ...args),
 onBeforeClose: callback => {
  const listener=async(_event,id)=>{
   try{ipcRenderer.send('dashboard:close-result',id,(await callback())===true);}
   catch{ipcRenderer.send('dashboard:close-result',id,false);}
  };
  ipcRenderer.on('dashboard:before-close',listener);
  return ()=>ipcRenderer.removeListener('dashboard:before-close',listener);
 }
});
