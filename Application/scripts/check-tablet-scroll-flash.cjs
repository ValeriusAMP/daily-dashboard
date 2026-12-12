// From Application/: npm run build -- --mode tablet --outDir "$BUILD" &&
// node scripts/check-tablet-scroll-flash.cjs "$BUILD" "$EVIDENCE"
// Optional: CHROME_PATH, CASES (comma-separated), SWIPES (even, >=4), HEADED=1.
// Browser/CDP only, not Android WebView or a physical display capture.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { chromium, expect } = require('@playwright/test');
// Image decoder bundled by this project's locked Playwright version.
const { jpegjs } = require('playwright-core/lib/utilsBundle');
const cases = {
  'dark-landscape': [1180, 820, 'dark'], 'light-landscape': [1180, 820, 'light'],
  'dark-portrait': [820, 1180, 'dark'], 'light-portrait': [820, 1180, 'light'],
  'dark-overscroll-none': [1180, 820, 'dark', '.board-scroll{overscroll-behavior-y:none!important}'],
  'dark-no-card-blur': [1180, 820, 'dark', '.task-card{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'],
  'dark-opaque-scrollport': [1180, 820, 'dark', '.board-scroll{background-color:var(--bg)!important}'],
  'dark-landscape-editor': [1180, 820, 'dark', '', true],
};
const statuses = ['todo', 'doing', 'done'], priorities = ['high', 'medium', 'low'];
const perCell = 24;
const tasks = priorities.flatMap(priority => statuses.flatMap(status => Array.from({ length: perCell }, (_, order) => ({
  id: `${priority}-${status}-${order}`, title: `Scroll fixture · ${priority} ${status} ${order + 1}${order % 4 ? '' : ' with a longer wrapped title'}`,
  status, priority, order, body: '## Synthetic scroll fixture\n- [ ] Inspect board frames\n', archived: false, revision: '0',
  ...(order % 3 === 0 ? { due: '2026-11-25' } : {}),
}))));
const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const percentile = (list, p) => list.length ? [...list].sort((a,b) => a-b)[Math.ceil(list.length*p)-1] : null;
const round = n => n == null ? null : +n.toFixed(2);

function measureBrown(data, box, width, height) {
  const img = jpegjs.decode(Buffer.from(data, 'base64'), { useTArray:true });
  let brown = 0, total = 0;
  const x0 = Math.max(0, Math.ceil(box.x / width * img.width));
  const x1 = Math.min(img.width, Math.floor((box.x+box.width) / width * img.width));
  const y0 = Math.max(0, Math.ceil(box.y / height * img.height));
  const y1 = Math.min(img.height, Math.floor((box.y+box.height) / height * img.height));
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) {
    const i = 4*(y*img.width+x), r=img.data[i],g=img.data[i+1],b=img.data[i+2];
    if (r >= 50 && r <= 225 && r-g >= 13 && g-b >= 8 && r-g <= 2.6*(g-b)) brown++;
    total++;
  }
  assert(total > 0, 'Screencast board crop is empty');
  return brown/total;
}

async function run(browser, url, name, output, swipes) {
  const [width,height,theme,probe,editor] = cases[name];
  const dir = path.join(output,name);
  await fs.mkdir(dir, { recursive:true });
  const page = await browser.newPage({ viewport:{width,height}, hasTouch:true, isMobile:true, deviceScaleFactor:1, timezoneId:'UTC' });
  const errors = [], warnings = [], layers = [], frames = [], phases = [], releases = [];
  let phase = 'setup';
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if(message.type()==='error') errors.push(message.text());
    if(message.type()==='warning') warnings.push(message.text());
  });
  page.on('requestfailed', request => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  await page.addInitScript(({ tasks, theme }) => {
    localStorage.setItem('vc-demo-tasks', JSON.stringify(tasks));
    localStorage.setItem('vc-dashboard-theme', theme);
  }, {tasks,theme});
  const cdp = await page.context().newCDPSession(page);
  cdp.on('LayerTree.layerTreeDidChange', event => layers.push({phase, time:Date.now(), layers:event.layers}));
  cdp.on('Page.screencastFrame', frame => {
    frames.push({phase, ...frame});
    cdp.send('Page.screencastFrameAck', {sessionId:frame.sessionId}).catch(()=>{});
  });
  try {
    await page.goto(url);
    await expect(page.locator('.tablet-layout .board-scroll')).toBeVisible();
    await expect(page.locator('.board-scroll .board-cell .task-card')).toHaveCount(tasks.length);
    const counts = await page.locator('.board-cell').evaluateAll(cells => cells.map(c => c.querySelectorAll('.task-card').length));
    assert.deepEqual(counts,Array(9).fill(perCell));
    if (editor) { await page.locator('.board-scroll .card-open').first().click(); await expect(page.locator('.editor-panel')).toBeVisible(); }
    if (probe) await page.addStyleTag({content:probe});
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const info = await page.evaluate(() => {
      const board = document.querySelector('.board-scroll'), rect = board.getBoundingClientRect();
      const selectors = ['html','body','.app','.workspace','.board-pane','.board-scroll','.board-grid','.task-card'];
      const props = ['backgroundColor','backgroundImage','overflowX','overflowY','overscrollBehaviorY','touchAction','backdropFilter','transform','contain','position'];
      const style = Object.fromEntries(selectors.map(s => [s,Object.fromEntries(props.map(prop => [prop,getComputedStyle(document.querySelector(s))[prop]]))]));
      return {max:board.scrollHeight-board.clientHeight, box:rect.toJSON(), style, viewport:{width:innerWidth,height:innerHeight}, dpr:devicePixelRatio};
    });
    assert(info.max > info.box.height*3, 'Fixture must provide genuine vertical overflow');
    const { root } = await cdp.send('DOM.getDocument');
    const nodes = {};
    for (const selector of ['.board-scroll','.board-grid','.task-card']) {
      const {nodeId} = await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
      const {node} = await cdp.send('DOM.describeNode',{nodeId});
      nodes[selector] = node.backendNodeId;
    }
    await cdp.send('LayerTree.enable');
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:82,maxWidth:560,maxHeight:560,everyNthFrame:1});
    await page.evaluate(() => {
      const board = document.querySelector('.board-scroll');
      window.scrollSamples = []; window.scrollPhase = 'baseline';
      const sample = t => { window.scrollSamples.push([t,board.scrollTop,board.scrollLeft,scrollY,window.scrollPhase]); requestAnimationFrame(sample); };
      requestAnimationFrame(sample);
    });
    const mark = async next => { phase = next; phases.push({phase,time:Date.now()}); await page.evaluate(p=>{window.scrollPhase=p;}, phase); };
    const readY = () => page.locator('.board-scroll').evaluate(el => el.scrollTop);
    const {box,max} = info;
    const x = Math.round(box.x + box.width*.48), midY = box.y + box.height*.52;
    const span = Math.round(Math.min(300, box.height*.6));
    const touch = (type,y,timestamp) => cdp.send('Input.dispatchTouchEvent',{type,timestamp,touchPoints:y==null?[]:[{x,y:Math.round(y),id:1}]});
    for (const [where, start, first] of [['interior',max/2,1],['top',0,-1],['bottom',max,1]]) {
      await mark(`${where}-setup`);
      await page.locator('.board-scroll').evaluate((el,y)=>{el.scrollTop=y;},start);
      await sleep(100);
      await mark(where);
      for (let n=0;n<swipes;n++) {
        const sign = (n%2 ? -1 : 1)*first;
        const startY = Math.round(midY + sign*span/2);
        const from = await readY(), time = Date.now();
        // Pipeline touch delivery so compositor readback cannot serialize each
        // move. Fixed source timestamps preserve velocity on a loaded host.
        const t0 = Date.now()/1000;
        const sequence=[touch('touchStart',startY,t0)];
        for (let step=1;step<=5;step++) { await sleep(13); sequence.push(touch('touchMove',startY-sign*span*step/5,t0+step*.013)); }
        await sleep(10);
        sequence.push(touch('touchEnd',null,t0+.075));
        const releasedAt=Date.now();
        await Promise.all(sequence);
        const before = await readY();
        await sleep(48); // Let the fling start, then interrupt it with the opposite swipe.
        releases.push({phase,n,sign,time,releasedAt,from,before,after:await readY(),span});
      }
      await sleep(350);
    }
    await mark('positive-control');
    // Verify coverage detector on an actual briefly displayed composited brown frame.
    const controlFrames = frames.length;
    await page.evaluate(({x,y,width,height})=>{
      const control=document.createElement('div');control.id='scroll-flash-positive-control';
      control.style.cssText=`position:fixed;left:${x}px;top:${y}px;width:${width}px;height:${height}px;background:#79513a;z-index:2147483647;pointer-events:none`;
      document.body.append(control);
    },box);
    let checked=controlFrames, recordedControl=false;
    for (let i=0;i<40 && !recordedControl;i++) {
      await sleep(100);
      const newFrames=frames.slice(checked);
      checked=frames.length;
      recordedControl=newFrames.some(f=>measureBrown(f.data,box,width,height)>.6);
    }
    await page.locator('#scroll-flash-positive-control').evaluate(el=>el.remove());
    await mark('done');
    await cdp.send('Page.stopScreencast');
    const samples = await page.evaluate(() => window.scrollSamples);
    const uniqueLayerTrees = [...new Map(layers.filter(e=>e.layers).map(e=>[e.layers.map(l=>l.layerId).join(','), e])).values()];
    const layerReasons = [];
    for (const layer of (layers.at(-1)?.layers || []).filter(l=>l.drawsContent && (Object.values(nodes).includes(l.backendNodeId) || l.width >= box.width)).slice(0,10)) {
      layerReasons.push({ ...layer, ...(await cdp.send('LayerTree.compositingReasons',{layerId:layer.layerId}).catch(error=>({reasonError:error.message}))) });
    }
    const captured = [];
    for (const [i, frame] of frames.entries()) {
      const file = `frame-${String(i).padStart(4,'0')}.jpeg`;
      const brown = measureBrown(frame.data, box, width, height);
      captured.push({file, phase:frame.phase,brown, metadata:frame.metadata});
      await fs.writeFile(path.join(dir,file), Buffer.from(frame.data,'base64'));
    }
    const scrub = ['interior','top','bottom'];
    const during = captured.filter(f=>scrub.includes(f.phase));
    const candidates = during.filter(f=>f.brown >= .10);
    const controlMax = Math.max(0,...captured.filter(f=>f.phase==='positive-control').map(f=>f.brown));
    const movements = scrub.map(where => {
      const s=samples.filter(r=>r[4]===where), d=s.slice(1).map((r,i)=>r[1]-s[i][1]);
      const signs=d.filter(x=>Math.abs(x)>3).map(Math.sign);
      const gestures=releases.filter(r=>r.phase===where);
      return {where, frames:during.filter(f=>f.phase===where).length, min:Math.min(...s.map(r=>r[1])), max:Math.max(...s.map(r=>r[1])),
        reversals:signs.slice(1).filter((sign,i)=>sign!==signs[i]).length,
        postReleaseMoves:gestures.filter(r=>(r.after-r.before)*r.sign>8).length,
        beyondGestureMoves:gestures.filter(r=>Math.abs(r.after-r.from)>r.span+12).length,
        medianReleaseToNextMs:round(percentile(gestures.slice(1).map((r,i)=>r.time-gestures[i].releasedAt),.5)),
        p95RafMs:round(percentile(s.slice(1).map((r,i)=>r[0]-s[i][0]),.95))};
    });
    const summary = {name, taskCount:tasks.length, maxScroll:info.max, swipes:releases.length, captured:during.length,
      maxBrownPct:round(Math.max(0,...during.map(f=>f.brown))*100), candidates:candidates.map(f=>f.file), positiveControlPct:round(controlMax*100),
      maxLayerCount:Math.max(0,...layers.map(e=>e.layers?.length||0)), layerEvents:layers.length, movements, errors, warnings};
    await fs.writeFile(path.join(dir,'diagnostics.json'),JSON.stringify({summary, info,nodes, layerReasons, uniqueLayerTrees, samples, phases, releases, captured},null,2));
    console.log(JSON.stringify(summary));
    assert.equal(errors.length,0, 'Browser reported an error; see diagnostics');
    assert(controlMax>.6, 'Failed to capture the positive-control flash');
    for (const m of movements) {
      assert(m.frames>=5 && m.max-m.min>100 && m.reversals>=2, `Did not exercise ${m.where}: ${JSON.stringify(m)}`);
    }

    assert(movements[1].min<=1 && movements[2].max>=max-1, 'Boundary cases did not reach both ends');
    assert(movements[0].postReleaseMoves+movements[0].beyondGestureMoves>0, 'No measurable kinetic movement from fling-enabled input');
    return summary;
  } finally { await page.context().close(); }
}

(async()=>{
  assert(process.argv.length===4, 'Usage: node scripts/check-tablet-scroll-flash.cjs BUILD_DIR NEW_EVIDENCE_DIR');
  const build = await fs.realpath(process.argv[2]), output = path.resolve(process.argv[3]);
  const selected = (process.env.CASES || Object.keys(cases).join(',')).split(',');
  const swipes = Number(process.env.SWIPES || 12);
  assert(Number.isInteger(swipes) && swipes>=4 && swipes%2===0, 'SWIPES must be even and at least 4');
  for(const name of selected) assert(Object.hasOwn(cases,name),`Unknown case ${name}`);
  await fs.access(path.join(build,'index.html'));
  await fs.mkdir(path.dirname(output),{recursive:true});
  await fs.mkdir(output); // Avoid mixing captures from different runs.
  const server = http.createServer(async(req,res)=>{
    try {
      const url = new URL(req.url,'http://localhost');
      if (url.pathname==='/favicon.ico') { res.writeHead(204).end(); return; }
      const file = await fs.realpath(path.resolve(build,`.${url.pathname==='/'?'/index.html':url.pathname}`));
      if (!file.startsWith(build+path.sep)) throw Error('Outside build');
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath:process.env.CHROME_PATH||chromium.executablePath(),headless:process.env.HEADED!=='1' });
    const version = browser.version();
    const browserCdp = await browser.newBrowserCDPSession();
    const {gpu} = await browserCdp.send('SystemInfo.getInfo');
    const url = `http://127.0.0.1:${server.address().port}/`;
    const results = [];
    for (const name of selected) results.push(await run(browser,url,name,output,swipes));
    await fs.writeFile(path.join(output,'summary.json'),JSON.stringify({version,gpu,results},null,2));
    if(results.some(r=>r.candidates.length)) { console.error('Brown-frame candidate(s) detected; inspect JPEGs and diagnostics for false positives.'); process.exitCode=2; }
  } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(error=>{console.error(error);process.exitCode=1;});
