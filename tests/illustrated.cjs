const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
(async()=>{const root=path.resolve(__dirname,'..'),browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1520,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 fs.mkdirSync(path.join(root,'test-output'),{recursive:true});
 const url=f=>pathToFileURL(path.join(root,f)).href;
 await page.goto(url('dist/simulation.html'));await page.waitForFunction(()=>window.galaaEnv?.observe().time>34.5);
 await page.evaluate(()=>{playing=false;update()});await page.waitForFunction(()=>document.querySelector('.plate-sheet img').naturalWidth===1624);
 await page.screenshot({path:path.join(root,'test-output/07-illustrated.png')});
 const scenes=await page.evaluate(()=>{
  const summary=[];for(const seed of [9001,9002,9003]){
   galaaEnv.reset(seed);const demand=sim.cars;for(const c of demand){if(!c.route.every(k=>net.lanes[k]&&PLATE.lanes[k]))throw Error('Missing geometry '+c.id);
    for(let j=1;j<c.route.length;j++){const a=PLATE.lanes[c.route[j-1]].at(-1),b=PLATE.lanes[c.route[j]][0];if(Math.hypot(a[0]-b[0],a[1]-b[1])>.3)throw Error('Separated tracks '+c.route[j])}}
   let n=0;while(!sim.done&&n++<650)sim.step(sim.select('fixed'));
   const h=sim.cars.filter(c=>c.hero).map(c=>[c.origin,c.dest]);summary.push({seed,end:sim.t,arrived:sim.complete,trips:new Set(demand.map(c=>c.bypass||c.origin+'-'+c.dest)).size,bypass:demand.filter(c=>c.bypass).length,h});
  }return summary});
 for(const s of scenes){assert.equal(s.arrived,80);assert(s.trips>9);assert.deepEqual(s.h,[['W','b'],['E','d']])}
 await page.selectOption('#seed','9003');await page.waitForFunction(()=>sim.t>1);await page.click('#play');
 const t=await page.evaluate(()=>sim.t);await page.click('[data-cam=street]');await page.click('[data-cam=aerial]');assert.equal(await page.evaluate(()=>sim.t),t);
 await page.goto(url('index.html'));await page.click('[data-go=square]');const frame=page.frameLocator('#trafficFrame');await frame.locator('.plate-sheet').waitFor();await frame.getByText('حركة متنوّعة',{exact:true}).count();
 await frame.locator('#play').click();await page.locator('#frame').screenshot({path:path.join(root,'test-output/04-square.png')});
 await page.click('#backArrow');await page.locator('#home').waitFor();await page.click('#settingsButton');await page.check('#showMetrics');await page.click('#backArrow');await page.click('[data-go=square]');await frame.locator('#active').waitFor();await frame.locator('#play').click();await page.locator('#frame').screenshot({path:path.join(root,'test-output/05-counters.png')});await page.click('#backArrow');assert.deepEqual(errors,[]);console.log(JSON.stringify(scenes));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
