const fs=require('node:fs/promises');
const path=require('node:path');

(async()=>{
 const root=path.resolve(__dirname,'..'),pkg=require('../package.json');
 const electron=require('electron');
 await fs.access(electron);
 await fs.access(path.join(root,'dist/index.html'));
 const appDir=path.join(path.dirname(electron),'resources','app');
 const manifestPath=path.join(appDir,'package.json');
 const name='vc-dashboard-local-development-runtime';
 let existing;
 try{existing=JSON.parse(await fs.readFile(manifestPath,'utf8'));}
 catch(error){if(error.code!=='ENOENT')throw error;}
 if(existing&&existing.name!==name)throw Error('The Electron runtime already contains another application. It was left unchanged.');
 const bootstrap=`// Local development entry point; the stock Electron EXE is unchanged.\nif(process.env.DASHBOARD_DEV!=='1')process.env.DASHBOARD_DEV='0';\nrequire(${JSON.stringify(path.join(root,'electron','main.cjs'))});\n`;
 await fs.mkdir(appDir,{recursive:true});
 await fs.writeFile(path.join(appDir,'bootstrap.cjs'),bootstrap);
 await fs.writeFile(manifestPath,JSON.stringify({name,version:pkg.version,private:true,main:'bootstrap.cjs'},null,2)+'\n');
 console.log('Local application entry prepared. Windows policy and executable binaries are unchanged.');
 console.log(`Runtime: ${electron}`);
})().catch(error=>{console.error(`Local launch preparation failed: ${error.message}`);process.exitCode=1;});
