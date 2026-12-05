/* Train Double DQN and evaluate matched, held-out traffic demand using the browser engine. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),out=path.join(root,'reports','runs');
const M=require('../src/engine'), net=M.prep(require('../data/final/network/network.json')), cfg=JSON.parse(fs.readFileSync(path.join(root,'config.web.json'),'utf8'));
const random=M.rng(712493), H=32, A=net.phases.length;
const write=(name,v)=>fs.writeFileSync(path.join(out,name),typeof v==='string'?v:JSON.stringify(v));
const D=new M.Sim(net,cfg,M.scenario(net,cfg,1)).obs().vector.length;
const matrix=(a,b,scale)=>Array.from({length:a},()=>Array.from({length:b},()=>(random()*2-1)*scale));
const online={W1:matrix(D,H,Math.sqrt(6/D)),b1:Array(H).fill(0),W2:matrix(H,A,Math.sqrt(6/H)),b2:Array(A).fill(0)};
let target=structuredClone(online);
const HP={D,H,A,gamma:.97,learningRate:.001,batch:24,replay:5000,targetUpdates:150,trainingRng:712493};
const replay=[],adam={},lossHistory=[],training=[];let cursor=0,updates=0;
const flat=w=>[...w.W1,...w.W2,w.b1,w.b2];
const params=flat(online), first=params.map(p=>p.map(()=>0)),second=params.map(p=>p.map(()=>0));
function forward(w,x){const h=w.b1.slice(),q=w.b2.slice();
 for(let i=0;i<D;i++)for(let j=0;j<H;j++)h[j]+=x[i]*w.W1[i][j];
 for(let j=0;j<H;j++){h[j]=Math.max(0,h[j]);for(let k=0;k<A;k++)q[k]+=h[j]*w.W2[j][k]}return {h,q}}
function best(q,m){let a=-1;for(let i=0;i<A;i++)if(m[i]&&(a<0||q[i]>q[a]))a=i;return a}
function learn(){
 const gradient=params.map(v=>v.map(()=>0));let loss=0;
 for(let b=0;b<HP.batch;b++){
  const {x,a,r,y,terminal,m}=replay[Math.floor(random()*replay.length)];
  const qnext=terminal?0:forward(target,y).q[best(forward(online,y).q,m)];
  const {h,q}=forward(online,x),delta=q[a]-r-HP.gamma*qnext,err=Math.max(-1,Math.min(1,delta))/HP.batch;
  loss+=Math.abs(delta)<1?delta*delta/2:Math.abs(delta)-.5;
  gradient.at(-1)[a]+=err;
  for(let j=0;j<H;j++){gradient[D+j][a]+=err*h[j];if(h[j]===0)continue;
   const dh=err*online.W2[j][a];gradient[D+H][j]+=dh;
   for(let i=0;i<D;i++)gradient[i][j]+=dh*x[i];
  }
 }
 updates++;const alpha=HP.learningRate*Math.sqrt(1-.999**updates)/(1-.9**updates);
 for(let i=0;i<params.length;i++)for(let j=0;j<params[i].length;j++){
  const g=gradient[i][j];first[i][j]=.9*first[i][j]+.1*g;second[i][j]=.999*second[i][j]+.001*g*g;
  params[i][j]-=alpha*first[i][j]/(Math.sqrt(second[i][j])+1e-8);
 }
 if(updates%HP.targetUpdates===0)target=structuredClone(online);
 return loss/HP.batch;
}
for(let seed=cfg.trainingSeeds[0];seed<=cfg.trainingSeeds[1];seed++){
 const sim=new M.Sim(net,cfg,M.scenario(net,cfg,seed)),epsilon=Math.max(.07,.95-(seed-1)*.011),losses=[];
 let ret=0,x=sim.obs().vector;
 while(!sim.done&&sim.t<1200){
  const mask=sim.mask(),allowed=mask.map((ok,i)=>ok?i:-1).filter(i=>i>=0);
  const a=random()<epsilon?allowed[Math.floor(random()*allowed.length)]:best(forward(online,x).q,mask);
  const z=sim.step(a),y=z.observation.vector;ret+=z.reward;
  const transition={x,a,r:z.reward,y,terminal:z.done,m:sim.mask()};
  if(replay.length<HP.replay)replay.push(transition);else{replay[cursor]=transition;cursor=(cursor+1)%HP.replay}
  if(replay.length>=96)losses.push(learn());x=y;
 }
 if(!sim.done)throw Error('Training gridlock '+seed);
 training.push({seed,episodeReturn:ret,loss:losses.reduce((a,b)=>a+b,0)/(losses.length||1),epsilon,meanWait:sim.metrics().meanWait});
 if(seed%25===0){write('checkpoint-'+seed+'.json',online);console.log('trained',seed)}
}
write('training.json',training);write('model.json',online);write('hyperparameters.json',{...HP,updates});
function csv(rows){const fields=Object.keys(rows[0]);return [fields.join(','),...rows.map(r=>fields.map(k=>r[k]).join(','))].join('\n')+'\n'}
write('training.csv',csv(training));
const runs=[],tripLines=[];for(let seed=cfg.evaluationSeeds[0];seed<=cfg.evaluationSeeds[1];seed++){
 const demand=M.scenario(net,cfg,seed),signature=crypto.createHash('sha256').update(JSON.stringify(demand)).digest('hex');
 for(const controller of ['fixed','max','dqn']){
  const sim=new M.Sim(net,cfg,demand);let reward=0;
  while(!sim.done&&sim.t<1200)reward+=sim.step(sim.select(controller,online)).reward;
  if(!sim.done)throw Error('Evaluation gridlock '+seed+' '+controller);
  runs.push({seed,controller,signature,reward,...sim.metrics()});
  for(const c of sim.cars)tripLines.push({seed,controller,id:c.id,origin:c.origin,dest:c.dest,depart:c.depart,admission:c.admission,arrival:c.end,wait:c.wait});
 }
}
const stats=a=>{const mean=a.reduce((s,v)=>s+v,0)/a.length,sd=Math.sqrt(a.reduce((s,v)=>s+(v-mean)**2,0)/(a.length-1)),h=2.093*sd/Math.sqrt(a.length);return {mean,sd,lo:mean-h,hi:mean+h}};
const metrics=Object.keys(runs[0]).filter(k=>!['seed','controller','signature','approachWait','queueSeconds'].includes(k));
const summary={},paired={};
for(const mode of ['fixed','max','dqn']){
 const rows=runs.filter(r=>r.controller===mode);summary[mode]=Object.fromEntries(metrics.map(k=>[k,stats(rows.map(r=>r[k]))]));
 summary[mode].approaches=M.keys.map((_,i)=>stats(rows.map(r=>r.approachWait[i])));
 paired[mode]=Object.fromEntries(metrics.map(k=>[k,stats(rows.map(r=>r[k]-runs.find(v=>v.seed===r.seed&&v.controller==='fixed')[k]))]));
}
write('evaluation.json',runs);write('trips.csv',csv(tripLines));write('summary.json',summary);write('paired.json',paired);
console.log(Object.fromEntries(Object.entries(summary).map(([k,v])=>[k,v.meanWait])));

