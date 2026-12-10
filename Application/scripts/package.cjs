const path=require('node:path');
const {build,Platform,Arch}=require('electron-builder');
const {WineVmManager}=require('app-builder-lib/out/vm/WineVm');

// electron-builder 26.18 invokes its Windows uninstaller generator with only
// __COMPAT_LAYER. Preserve SYSTEMROOT/PATH/TEMP so that executable can start.
if(process.platform==='win32'){
 const execWine=WineVmManager.prototype.execWine;
 WineVmManager.prototype.execWine=function(config){return execWine.call(this,{...config,options:{...config.options,env:{...process.env,...config.options?.env}}});};
}
process.env.ELECTRON_BUILDER_CACHE=path.resolve('.runtime/builder-cache');
process.env.CSC_IDENTITY_AUTO_DISCOVERY='false';
process.env.PATH=path.dirname(process.execPath)+path.delimiter+process.env.PATH;
const prepackaged=process.argv.includes('--prepackaged')?path.resolve('release/win-unpacked'):undefined;
const config={...(process.argv.includes('--staging')?{directories:{output:'.runtime/v1-final'}}:{}),
 ...(process.env.DASHBOARD_ELECTRON_ZIP==='1'?{electronDist:path.resolve(`.runtime/electron-v${require('electron/package.json').version}-win32-x64.zip`)}:{})};
build({targets:Platform.WINDOWS.createTarget(process.argv.includes('--dir')?'dir':'nsis',Arch.x64),publish:'never',prepackaged,config}).then(files=>console.log('Built:',files.join('\n'))).catch(error=>{console.error(error);process.exit(1);});
