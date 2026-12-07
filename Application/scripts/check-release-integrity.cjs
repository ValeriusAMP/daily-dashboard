const fs=require('node:fs/promises');
const {createReadStream}=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const asar=require('@electron/asar');

(async()=>{
 const pkg=require('../package.json'),base='release',archive=path.join(base,'win-unpacked/resources/app.asar');
 const manifest=JSON.parse(asar.extractFile(archive,'package.json'));
 assert.equal(manifest.version,pkg.version);
 assert.deepEqual(Object.keys(manifest.dependencies),['yaml']);
 async function verifyTree(dir){
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
   const filename=path.join(dir,entry.name);
   if(entry.isDirectory())await verifyTree(filename);
   else assert.deepEqual(asar.extractFile(archive,filename),await fs.readFile(filename),`Packaged file differs: ${filename}`);
  }
 }
 await verifyTree('electron');await verifyTree('dist');
 const files=asar.listPackage(archive).map(f=>f.replaceAll('\\','/'));
 assert.equal(files.some(f=>/^\/(src|scripts|tests|screenshots|\.runtime)\//.test(f)),false);
 assert.equal(files.some(f=>/^\/node_modules\/(?!yaml(?:\/|$))/.test(f)),false);
 assert.equal(asar.extractFile(archive,'electron/main.cjs').toString().includes('remote-debugging-port'),false);
 await assert.rejects(fs.access(path.join(base,'win-unpacked/resources/app')));
 assert.deepEqual(await fs.readFile(path.join(base,'win-unpacked/THIRD-PARTY-NOTICES.txt')),await fs.readFile('THIRD-PARTY-NOTICES.txt'));
 const installer=`VC-Daily-Dashboard-Setup-${pkg.version}-x64.exe`;
 assert.ok((await fs.stat(path.join(base,installer))).size>50*1024*1024);
 const checksums=[];
 for(const filename of (await fs.readdir(base)).filter(f=>/^VC-Daily-Dashboard-Setup-[\d.]+-x64\.exe$/.test(f)).sort()){
  const hash=crypto.createHash('sha256');for await(const chunk of createReadStream(path.join(base,filename)))hash.update(chunk);
  checksums.push(`${hash.digest('hex')}  ${filename}`);
 }
 await fs.writeFile(path.join(base,'SHA256SUMS.txt'),checksums.join('\n')+'\n');
 console.log(`Package integrity passed for ${pkg.version}: all renderer/main/preload/repository files match, only yaml ships as a Node dependency, no fixtures/debug bootstrap, installer and notices present. SHA256SUMS.txt updated. Native launch is a separate check.`);
})().catch(e=>{console.error(e);process.exit(1);});
