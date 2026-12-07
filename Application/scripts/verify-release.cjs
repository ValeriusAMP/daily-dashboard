const fs=require('node:fs/promises');
const {createReadStream}=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const asar=require('@electron/asar');

(async()=>{
 const pkg=require('../package.json'),base=process.argv.includes('--staging')?'.runtime/v1-final':'release',unpacked=path.join(base,'win-unpacked'),archive=path.join(unpacked,'resources/app.asar');
 const files=asar.listPackage(archive).map(f=>f.replaceAll('\\','/'));
 for(const name of await fs.readdir('electron')){
  const source=await fs.readFile(path.join('electron',name));
  assert.deepEqual(asar.extractFile(archive,`electron/${name}`),source,`Packaged source differs: ${name}`);
 }
 const manifest=JSON.parse(asar.extractFile(archive,'package.json'));
 assert.equal(manifest.version,pkg.version);assert.deepEqual(Object.keys(manifest.dependencies),['yaml']);
 const yaml=JSON.parse(asar.extractFile(archive,path.join('node_modules','yaml','package.json')));
 assert.equal(yaml.version,require('yaml/package.json').version);
 for(const filename of await fs.readdir('dist/assets'))assert.deepEqual(asar.extractFile(archive,path.join('dist/assets',filename)),await fs.readFile(path.join('dist/assets',filename)));
 assert.equal(files.some(f=>/^\/(src|scripts|tests|screenshots|\.runtime)\//.test(f)),false);
 assert.equal(files.some(f=>/^\/node_modules\/(?!yaml(?:\/|$))/.test(f)),false);
 assert.equal(files.includes('/dist/index.html'),true);
 assert.equal(asar.extractFile(archive,'electron/main.cjs').toString().includes('remote-debugging-port'),false);
 await assert.rejects(fs.access(path.join(unpacked,'debug.log')));
 assert.deepEqual(await fs.readFile(path.join(unpacked,'THIRD-PARTY-NOTICES.txt')),await fs.readFile('THIRD-PARTY-NOTICES.txt'));
 assert.deepEqual((await fs.readdir(path.join(unpacked,'locales'))).sort(),['en-US.pak','zh-CN.pak']);
 const filename=`VC-Daily-Dashboard-Setup-${pkg.version}-x64.exe`,source=path.resolve(base,filename),destination=path.resolve('release',filename);
 assert.ok((await fs.stat(source)).size>50*1024*1024,'Installer looks like an intermediate stub');
 if(source!==destination)await fs.copyFile(source,destination);
 const hash=crypto.createHash('sha256');for await(const chunk of createReadStream(destination))hash.update(chunk);const sha256=hash.digest('hex');
 await fs.writeFile('release/SHA256SUMS.txt',`${sha256}  ${filename}\n`);
 async function size(dir){let total=0;for(const entry of await fs.readdir(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);total+=entry.isDirectory()?await size(file):(await fs.stat(file)).size;}return total;}
 const qa=JSON.parse(await fs.readFile('.runtime/native-qa-current.json','utf8'));
 const native=JSON.parse(await fs.readFile(path.join(qa.qa,'acceptance.json'),'utf8'));
 const idle=JSON.parse(await fs.readFile(path.join(qa.qa,'idle-metrics.json'),'utf8'));
 assert.equal(native.passed,true);
 const result={version:pkg.version,filename,sha256,installerBytes:(await fs.stat(destination)).size,installedBytes:await size(unpacked),runtimePackages:['yaml'],nativeAcceptance:native.checks,idle,interactiveMemory:native.memory,signature:'unsigned',installerWizard:'per-user and directory pages inspected; full install/uninstall not run'};
 await fs.writeFile('.runtime/v1-validation.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exit(1);});
