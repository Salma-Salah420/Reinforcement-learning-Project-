import {chromium,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true, args:['--enable-webgl','--ignore-gpu-blocklist'],
});
try {
  const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.stack||error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.goto(process.env.QA_URL||'http://127.0.0.1:4173/',{waitUntil:'networkidle'});
  const canvas=page.locator('canvas[data-ready][data-context-map="flat"][data-nile-water="animated"]');
  await expect(canvas).toBeVisible({timeout:30000});
  await page.getByRole('button',{name:'Pause simulation',exact:true}).click();
  await page.getByRole('button',{name:'Reset simulation',exact:true}).click();
  await page.getByRole('button',{name:'Expand scene to full screen',exact:true}).click();
  await page.waitForTimeout(450);
  await page.screenshot({path:'qa/world-overview.png'});
  const waterArea={x:55,y:753,width:210,height:77};
  const still=await page.screenshot({clip:waterArea});
  await page.getByRole('button',{name:'Start simulation',exact:true}).click();
  await page.waitForTimeout(1050);
  const ripples=await page.screenshot({clip:waterArea,path:'qa/world-water.png'});
  assert.ok(!still.equals(ripples),'Water surface should animate during playback');
  await page.getByRole('button',{name:'Pause simulation',exact:true}).click();
  await page.getByRole('button',{name:'Reset simulation',exact:true}).click();
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Zoom in',exact:true}).click();
  await page.waitForTimeout(450);
  await page.screenshot({path:'qa/world-square.png'});
  await page.getByRole('button',{name:'Top-down camera',exact:true}).click();
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Zoom out',exact:true}).click();
  await page.waitForTimeout(450);
  await page.screenshot({path:'qa/world-context.png'});
  await page.getByRole('button',{name:'Reset camera',exact:true}).click();
  await page.evaluate(()=>document.exitFullscreen());
  await page.setViewportSize({width:390,height:844});
  await expect(canvas).toBeVisible();
  await page.evaluate(()=>scrollTo(0,0));
  await page.screenshot({path:'qa/world-mobile.png',fullPage:true});
  const stats=JSON.parse(await canvas.getAttribute('data-render-stats'));
  await writeFile('qa/world-qa.json',JSON.stringify({errors,waterAnimationChecked:true,contextMap:await canvas.getAttribute('data-context-map'),water:await canvas.getAttribute('data-nile-water'),render:{calls:stats.calls,triangles:stats.triangles,textures:stats.textures}},null,2));
  assert.deepEqual(errors,[]);
  console.log('World scene, square close-up, flat context and mobile capture passed.');
}finally{
  await browser.close();
}
