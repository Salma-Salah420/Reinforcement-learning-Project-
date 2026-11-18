import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 for(const group of [0,1,2,3,4,5]){
  await page.goto('http://127.0.0.1:4173/?fleet-sheet='+group);
  await expect(page.locator('canvas')).toBeVisible({timeout:30000});
  await expect(page.getByText(['nissan-sentra','bmw-320i','renault-megane','kia-picanto','suzuki-swift','cta-mcv-c120'][group],{exact:true})).toBeVisible({timeout:30000});
  await page.screenshot({path:'qa/fleet-sheet-'+group+'.png'});
 }
 console.log(errors);
 if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
