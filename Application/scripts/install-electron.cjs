const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {Readable}=require('node:stream');
const {createWriteStream}=require('node:fs');
const {execFileSync}=require('node:child_process');
(async()=>{
 const version=require('electron/package.json').version;
 const name=`electron-v${version}-win32-x64.zip`,dir=path.resolve('.runtime');await fs.mkdir(dir,{recursive:true});const zip=path.join(dir,name);
 const response=await fetch(`https://github.com/electron/electron/releases/download/v${version}/${name}`,{signal:AbortSignal.timeout(180000)});if(!response.ok)throw Error(`Download failed: ${response.status}`);
 await pipeline(Readable.fromWeb(response.body),createWriteStream(zip));
 const hash=crypto.createHash('sha256').update(await fs.readFile(zip)).digest('hex');if(hash!==require('electron/checksums.json')[name])throw Error('Electron checksum mismatch');
 const dest=path.resolve('node_modules/electron/dist');await fs.mkdir(dest,{recursive:true});
 execFileSync('powershell.exe',['-NoProfile','-Command',`Expand-Archive -LiteralPath '${zip.replaceAll("'","''")}' -DestinationPath '${dest.replaceAll("'","''")}' -Force`]);
 await fs.writeFile('node_modules/electron/path.txt','electron.exe');console.log(`Electron ${version} installed and checksum verified.`);
})().catch(e=>{console.error(e);process.exit(1);});
