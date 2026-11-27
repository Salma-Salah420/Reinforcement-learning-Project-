const $=id=>document.getElementById(id),net=Midan.prep(NETWORK),cfg=CONFIG;
IllustratedTraffic.configure(net,PLATE);
let view,sim,playing=true,controller='fixed',elapsed=0,speed=1,uiClock=0,lastFrame=0;
const digits=new Intl.NumberFormat('ar-EG',{maximumFractionDigits:0}),num=x=>digits.format(x);
function restart(seed=Number($('seed').value),preview=false){
 sim=new Midan.Sim(net,cfg,IllustratedTraffic.demand(net,cfg,seed,PLATE));elapsed=0;
 if(preview)while(sim.t<34)advance();
 view?.reset(sim);update();
}
function advance(){if(Math.round(sim.t/cfg.dt)%Math.round(cfg.decisionSeconds/cfg.dt)===0)sim.request=sim.select(controller);sim.tick()}
function update(){if(!sim)return;const o=sim.obs();$('time').textContent=num(sim.t)+' ث';$('active').textContent=num(o.active);$('done').textContent=num(sim.complete)+' / '+num(sim.cars.length);$('waiting').textContent=num(o.total);
 $('play').textContent=sim.done?'عيد المشهد':playing?'وقّف':'كمّل';}
function mode(name){view.change(name);for(const b of document.querySelectorAll('[data-cam]'))b.classList.toggle('on',b.dataset.cam===name);
 $('camname').textContent={aerial:'من فوق الميدان',orbit:'الميدان المجسّم',street:'على الرصيف',driver:'جوه العربية'}[name];$('sites').hidden=name!=='street';$('driver').hidden=$('cockpit').hidden=name!=='driver';}
function frame(ms){const dt=lastFrame?Math.min((ms-lastFrame)/1000,.18):0;lastFrame=ms;
 if(playing&&!sim.done){elapsed+=dt*speed;while(elapsed>=cfg.dt&&!sim.done){advance();elapsed-=cfg.dt}}
 view.draw(sim,playing&&!sim.done?Math.min(1,elapsed/cfg.dt):1,dt);
 if(view.state.mode==='driver'){const c=sim.cars.find(c=>c.hero===view.state.hero);$('needle').setAttribute('transform','rotate('+c.v*6+' 398 768)')}
 if((uiClock+=dt)>.20){uiClock=0;update()}requestAnimationFrame(frame)}
function panel(html){$('panelbody').innerHTML=html;$('panel').showModal()}
$('story').onclick=()=>{const where=c=>c.state==='pending'?'لسه في بداية المشوار':c.state==='done'?'عدّى الميدان ووصل للمخرج':'قطع '+num(100*c.covered/c.total)+'٪ من مشواره جوه الخريطة';
 panel('<h2>الشخصيات</h2><div class="stories">'+[['g','عمو جلال','walk-galal','جلال خارج يفسّح أحفاده وياكل معاهم برّه. جاي من شارع التحرير في الدقي وهيعدّي كوبري الجلاء في طريقه لميدان التحرير.'],['s','سيتو سميحة','midan-woman','سميحة صرفت المعاش ورايحة الدقي تزور بنتها أميرة وتطمن عليها. جاية من ناحية ميدان التحرير وداخلة من الكوبري.']].map(([id,name,img,story])=>'<article><img alt="" src="'+MEDIA[img]+'"><h3>'+name+'</h3><p>'+story+'</p><small>'+where(sim.cars.find(c=>c.hero===id))+'</small></article>').join('')+'</div>')};
$('atlas').onclick=()=>openGarage(sim.cars);
$('close').onclick=()=>$('panel').close();$('play').onclick=()=>{if(sim.done){restart();playing=true}else playing=!playing;update()};
$('reset').onclick=()=>{restart();playing=true;update()};$('seed').onchange=()=>{restart();playing=true;update()};$('speed').onchange=e=>speed=Number(e.target.value);
try{
 view=IllustratedTraffic.viewer($('stage'),net,MEDIA,PLATE);restart(Number($('seed').value),true);
 const query=new URLSearchParams(window.parent!==window&&window.name.startsWith('embed=')?window.name:location.search);
 if(query.has('embed')){document.body.classList.add('embedded');view.setNames(query.get('names')==='1');document.body.classList.toggle('minimal-stats',query.get('stats')!=='1')}
 $('sites').innerHTML=net.sites.map((p,i)=>'<option value="'+i+'">'+net.roads[net.gateRoad[p.gate]].name+'</option>').join('');
 $('sites').value=String(view.state.site);
 $('sites').onchange=e=>{view.state.site=Number(e.target.value);view.state.head=view.state.tilt=0};
 $('driver').onchange=e=>{view.state.hero=e.target.value;view.state.head=view.state.tilt=0};
 document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>mode(b.dataset.cam));$('recenter').onclick=()=>view.resetCam();
 $('layers').onclick=()=>$('layerbox').hidden=!$('layerbox').hidden;$('ids').onchange=e=>view.debug.visible=e.target.checked;$('trace').onchange=e=>view.routes.visible=e.target.checked;
 window.galaaEnv={actions:Midan.keys.slice(),reset(seed){playing=false;restart(Number.isInteger(seed)?seed:9001);return sim.obs()},observe:()=>sim.obs(),
 step(action){const idx=typeof action==='number'?action:net.phases.findIndex(p=>p.includes(action));if(idx<0)throw Error('Unknown signal group');playing=false;const result=sim.step(idx);update();return result},
 getCamera:()=>view.state.mode};
 requestAnimationFrame(frame);
}catch(e){$('notice').hidden=false;$('notice').textContent='تعذّر تشغيل العرض الثلاثي الأبعاد. افتح الملف في متصفح بيدعم WebGL.';console.error(e);throw e}

