const dashboard = (() => {
  const byId = id => document.getElementById(id);
  const names = {bridge:'كوبري الجلاء', tahrir:'شارع التحرير', mesaha:'شارع المساحة', degaulle:'شارل ديجول'};

  const groups = {phase:'مرحلة الإشارة', queues:'طول الطوابير', timing:'التوقيت'};
  const features = {phase:'المرحلة', queue_0:'طابور ٠', queue_1:'طابور ١', green_seconds:'ثواني الأخضر', can_switch:'إمكانية التبديل'};
  const number = (value, digits=0) => Number(value).toLocaleString('en-US',{maximumFractionDigits:digits});
  const percent = value => '\u2066' + number(100 * value,1) + '%\u2069';
  const text = (id, value) => { byId(id).textContent = value; };
  let report, latest, lastKey, labels = {};
  const source = byId('decisionSource'), agent = byId('decisionAgent'), scenario = byId('scenario');
  const freeze = byId('freezeDecision');
  let frozen = null;
  function freezeAt(snapshot) {
    frozen = snapshot;
    if (!freeze) return;
    freeze.setAttribute('aria-pressed', String(!!frozen));
    freeze.textContent = frozen ? 'متابعة البث' : 'تثبيت القرار';
  }
  if (freeze) freeze.onclick = () => {
    freezeAt(frozen ? null : latest);
    renderDecision(); renderImportance();
  };
  function selectAgents() {
    const previous = agent.value || 'tahrir';
    const ids = source.value === 'live' ? Object.keys(names) :
      (report?.examples || []).filter(x=>x.policy===source.value).map(x=>x.agent);
    agent.replaceChildren(...ids.map(id=>new Option(names[id],id)));
    if (ids.includes(previous)) agent.value = previous;
  }
  function renderDecision() {
    const id = agent.value;
    const record = source.value === 'live' ? (frozen || latest)?.[id] :
      report?.examples.find(r=>r.agent === id && r.policy === source.value);
    byId('decisionData').hidden = !record;
    byId('decisionLoading').hidden = Boolean(record);
    if (freeze) {
      freeze.hidden = source.value !== 'live';
      freeze.disabled = !record;
    }
    if (!record) return;
    if (byId('treeScope')) byId('treeScope').textContent = names[id]+' · '+record.policy.toUpperCase()+' · '+number(record.time_s,1)+' s';
    const obs = record.observation, L = labels[id] || {q:['طابور ٠','طابور ١'], p:['المرحلة ٠','المرحلة ١']};
    const live = source.value === 'live';
    byId('decisionBadge').textContent = frozen ? 'لقطة ثابتة' : live ? 'مباشر' : 'تجربة مسجّلة';
    byId('decisionBadge').className = 'badge ' + (live ? 'live-badge' : 'rec-badge');
    text('decisionTime', record.policy.toUpperCase() + '  ·  ' + names[id] + '  ·  ' + number(record.time_s,1) + ' ث');
    const phaseName = k => L.p[k] || ('المرحلة ' + number(k));
    text('actualDecision', (obs.phase === record.executed_action ? 'تثبيت ' : 'تغيير إلى ') + phaseName(record.executed_action));
    if (freeze) {
      window.decisionVisuals.render(record, report?.trees?.[record.policy]?.[id], L);
      return;
    }
    const same = record.requested_action === record.executed_action;
    text('execution', 'المرحلة المطلوبة: ' + phaseName(record.requested_action) + '  ·  المرحلة المنفّذة: ' + phaseName(record.executed_action) + (same ? '' : '  (البيئة رفضت الطلب)'));
    text('queuePair', L.q[0] + ': ' + number(obs.queue_0) + ' عربية واقفة   ·   ' + L.q[1] + ': ' + number(obs.queue_1) + ' عربية واقفة   ·   الأخضر الحالي بقاله ' + number(obs.green_seconds) + ' ث');
    const guard = {'minimum green':'الحد الأدنى لمدة الأخضر فرض استمرار المرحلة الحالية.', 'maximum green with opposing demand':'بلغ الأخضر مدته القصوى وفي الاتجاه المقابل عربيات منتظرة.'};
    text('guard', record.timing_guard ? 'قيد التوقيت: ' + (guard[record.timing_guard] || record.timing_guard) : 'مفيش قيد توقيت: المرحلتين كانوا متاحين وقت الاختيار.');
    const conditions = record.tree_rule.map(rule => {
      const [feature, op, value] = rule.split(' ');
      const name = feature === 'queue_0' ? L.q[0] : feature === 'queue_1' ? L.q[1] : features[feature];
      return name + (op === '>' ? ' أكبر من ' : ' أقل من أو يساوي ') + number(value,2);
    });
    text('treePath', record.timing_guard ? 'قيد التوقيت حدد القرار.' : conditions.join(' ← ') || 'الشجرة لها نتيجة واحدة.');
    text('treeResult',record.timing_guard ? 'القرار إجباري ومستبعد من تقييم الشجرة.' : 'توقّع الشجرة: ' + phaseName(record.tree_phase) + ' · ' +
      (record.tree_agrees ? '✓ الشجرة وافقت الوكيل' : '✗ الشجرة اختلفت عن الوكيل'));
    byId('treeResult').className = record.timing_guard ? '' : record.tree_agrees ? 'agree' : 'disagree';
    text('reward',record.reward === undefined ? '' : 'مكافأة الوكيل لهذه الخطوة: ' + number(record.reward,2));
  }
  function renderImportance() {
    if (!report) return;
    const policy = source.value === 'live' ? ((frozen || latest)?.[agent.value]?.policy || 'dqn') : source.value;
    const match = row => row.policy === policy && row.agent === agent.value;
    const rankings = report.importance.filter(match).sort((a,b)=>b.change_fraction-a.change_fraction);
    byId('rankings').replaceChildren(...rankings.map(row=>{
      const item=document.createElement('div'), label=document.createElement('span'), bar=document.createElement('progress');
      label.textContent = groups[row.group] + ' · ' + percent(row.change_fraction) + ' (' + number(row.eligible) + ' من ' + number(row.two_choice) + ' قرار مؤهل)';
      bar.max=1; bar.value=Number(row.change_fraction); item.append(label,bar);return item;
    }));
    const fit=report.switches.find(match);
    if (fit) {
      text('fidelity', 'تطابق الشجرة الجديدة مع '+policy.toUpperCase()+' في الاختيارات الحرة على الاختبار الأصلي '+percent(fit.fidelity)+' من '+number(fit.n)+' قرار. توقّع الثبات دائمًا '+percent(fit.always_hold)+'.');
      const precision=fit.switch_precision ? percent(fit.switch_precision) : 'غير معرّفة';
      text('switchQuality','اكتشفت '+fit.tp+' من '+(+fit.tp + +fit.fn)+' تبديل. إنذارات كاذبة '+fit.fp+' · Precision '+precision+' · Recall '+(fit.switch_recall ? percent(fit.switch_recall) : 'غير معرّف'));
    }
  }
  let liveSelection, lastSummary, assisted = false;
  function activeExperiment(state){
    if(!byId('selectedOutcome') || !state)return;
    liveSelection=state;
    const id=state.experiment;
    const key=[state.scenario,state.controller,id,!!report,state.results?.[1]?.runId,state.results?.[2]?.runId].join(':');
    if(lastSummary===key)return;
    lastSummary=key;
    const saved=(state.controller.endsWith('_relief')?report?.hybrids:report?.runs)||[];
    const entries=saved.filter(r=>r.scenario===state.scenario && r.controller===state.controller)
                       .sort((a,b)=>a.demand_seed-b.demand_seed);
    const completed=state.results?.[id], row=entries[id-1];
    text('outcomeType',(completed?'Last completed run':'Recorded result')+' · '+methods[state.controller]+' · '+state.scenario);
    text('outcomeInfo', completed || row ?
      (completed||row).arrived+' / '+(completed||row).scheduled+' arrived  ·  '+fixed(completed?.wait??row.mean_waiting_time_s)+' s mean wait' : '—');
    const history=byId('runHistory');
    history.hidden=!Object.values(state.results||{}).some(Boolean);
    if(!history.hidden){
      history.replaceChildren(...[1,2].map(i=>{
        const run=state.results[i],box=document.createElement('div');
        const label=document.createElement('b'), note=document.createElement('span');
        label.textContent='Experiment '+i+' · '+methods[state.controller]+' · '+state.scenario;
        note.textContent=run ? 'Last completed run: '+run.arrived+' / '+run.scheduled+' arrived · '+fixed(run.wait)+' s mean wait' : 'No completed run yet';
        box.append(label,note);return box;
      }));
    }
    document.querySelectorAll('#experimentPair > div').forEach((box,i)=>{
      box.classList.toggle('current-run',i+1===id && scenario.value===state.scenario && focus.value===state.controller);
    });
  }
  if(byId('selectedOutcome'))byId('selectedOutcome').onclick=()=>{
    if(!liveSelection || !report)return;
    scenario.value=liveSelection.scenario;
    assisted=liveSelection.controller.endsWith('_relief');
    renderResults();
    focus.value=liveSelection.controller;
    focus.onchange();
  };
  const methods = {dqn:'DQN',sarsa:'SARSA',fixed_time:'Fixed time',longest_queue:'Longest queue',
    dqn_relief:'DQN + RingRelief',sarsa_relief:'SARSA + RingRelief'};
  const fixed = n => Number(n).toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2});
  const rate = n => number(100*n,2)+'%';
  const focus = byId('focusPolicy');
  function rowsIn(table,values,labels) {
    const columns=table.closest('table').querySelectorAll('thead th');
    table.replaceChildren(...values.map((row,i)=>{
      const tr=document.createElement('tr');
      tr.style.animationDelay= (i*45)+'ms';
      labels(row).forEach((v,j)=>{
        const cell=tr.insertCell();
        cell.dataset.label=columns[j].textContent;
        cell.textContent=v;
      });
      return tr;
    }));
  }
  function renderResults(){
    if(!report)return;
    const load=scenario.value, hybrid=load==='heavy' && assisted;
    const runs=(hybrid ? report.hybrids : report.runs).filter(r=>r.scenario===load);
    const seeds=[...new Set(runs.map(r=>+r.demand_seed))].sort((a,b)=>a-b);
    const experiment=r=>'Experiment '+(seeds.indexOf(+r.demand_seed)+1);
    const perMethod=key=>runs.filter(r=>r.controller===key).sort((a,b)=>a.demand_seed-b.demand_seed);
    const results=hybrid?['dqn_relief','sarsa_relief'].map(controller=>{
      const pair=perMethod(controller);
      const total=k=>pair.reduce((sum,r)=>sum+Number(r[k]),0);
      const scheduled=total('scheduled'),arrived=total('arrived');
      return {controller,scheduled,arrived,completion:arrived/scheduled,unfinished:scheduled-arrived,
        wait_seconds:pair.reduce((sum,r)=>sum+r.mean_waiting_time_s*r.scheduled,0)/scheduled,
        truncated_runs:pair.filter(r=>+r.remaining>0).length};
    }):report.evaluation.filter(r=>r.scenario===load);
    const tbody=byId('resultRows');
    rowsIn(tbody,results,row=>[methods[row.controller],fixed(row.wait_seconds),rate(row.completion),
      number(row.arrived)+' / '+number(row.scheduled),number(row.unfinished),number(row.truncated_runs)]);
    const maxWait=Math.max(1,...results.map(r=>+r.wait_seconds));
    const minWait=Math.min(...results.map(r=>+r.wait_seconds));
    const topRate=Math.max(...results.map(r=>+r.completion));
    const top=results.filter(r=>+r.completion===topRate);
    const fastest=results.find(r=>+r.wait_seconds===minWait);
    for (const [i,r] of results.entries()){
      const tr=tbody.rows[i];
      tr.cells[1].style.setProperty('--ratio',r.wait_seconds/maxWait);
      tr.cells[2].style.setProperty('--ratio',r.completion);
      if(focus) {
        const btn=document.createElement('button');
        btn.textContent=methods[r.controller];btn.className='inspect';
        btn.onclick=()=>{focus.value=r.controller;showPair()};
        tr.cells[0].replaceChildren(btn);
        tr.onclick=ev=>{if(ev.target!==btn)btn.click()};
      }
    }
    if(!focus)return;
    byId('compareSet').hidden=load!=='heavy';
    document.querySelectorAll('[data-load]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.load===load));
    document.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.set===(hybrid?'hybrid':'base')));
    text('comparisonName',hybrid?'Assisted control · Heavy':'Controller comparison');
    text('sampleSize',seeds.length+' experiments per controller');
    text('waitValue',fixed(minWait)+' s');
    text('waitNote',methods[fastest.controller]);
    text('rateValue',rate(topRate));
    text('rateNote',top.length===results.length?'All controllers':top.map(r=>methods[r.controller]).join(' & '));
    text('loadValue',number(fastest.scheduled));
    text('loadNote','2 × '+number(runs[0].scheduled)+' vehicles');
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    if(!motion.matches)document.querySelectorAll('.vista strong').forEach(n=>n.animate(
      [{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:300}));
    const previous=focus.value.replace('_relief','')+(hybrid?'_relief':'');
    focus.replaceChildren(...results.map(r=>new Option(methods[r.controller],r.controller)));
    if(results.some(r=>r.controller===previous))focus.value=previous;
    function showPair(){
      const choice=results.find(r=>r.controller===focus.value);
      const pair=perMethod(focus.value);
      [...tbody.rows].forEach((tr,i)=>{
        const active=results[i]===choice;
        tr.classList.toggle('inspected',active);
        tr.querySelector('button').setAttribute('aria-pressed',active);
      });
      byId('experimentPair').replaceChildren(...pair.map(r=>{
        const item=document.createElement('div');
        const label=document.createElement('strong'),value=document.createElement('b'),bar=document.createElement('progress'),note=document.createElement('span');
        label.textContent=experiment(r);
        item.classList.toggle('current-run',liveSelection?.experiment===seeds.indexOf(+r.demand_seed)+1 &&
          liveSelection?.scenario===scenario.value && liveSelection?.controller===focus.value);
        value.textContent=number(r.arrived)+' / '+number(r.scheduled)+' arrived';
        bar.max=+r.scheduled;bar.value=+r.arrived;bar.setAttribute('aria-label',label.textContent+' arrivals');
        note.textContent=fixed(r.mean_waiting_time_s)+' s mean wait · '+
          (hybrid?number(r.overrides)+' interventions':+r.remaining?'Time limit reached':'All arrived');
        item.append(label,value,bar,note);
        return item;
      }));
      text('arithmetic',number(pair[0].arrived)+' + '+number(pair[1].arrived)+' = '+number(choice.arrived)+' of '+
        number(choice.scheduled)+' arrived   ·   '+rate(choice.completion)+'   ·   '+fixed(choice.wait_seconds)+' s mean wait');
    }
    focus.onchange=showPair;
    showPair();
    rowsIn(byId('runDetails'),results.flatMap(r=>perMethod(r.controller)),r=>[methods[r.controller],experiment(r),
      number(r.arrived)+' / '+number(r.scheduled),number(r.never_inserted),number(r.inserted_unfinished),fixed(r.mean_waiting_time_s),r.collisions,r.teleports]);
  }
  document.querySelectorAll('[data-load]').forEach(btn=>btn.onclick=()=>{
    scenario.value=btn.dataset.load;assisted=false;renderResults();
  });
  document.querySelectorAll('[data-set]').forEach(btn=>btn.onclick=()=>{
    assisted=btn.dataset.set==='hybrid';renderResults();
  });

  source.onchange=()=>{freezeAt(null);selectAgents();renderDecision();renderImportance()};
  agent.onchange=()=>{renderDecision();renderImportance()};
  scenario.onchange=renderResults;
  selectAgents();
  fetch('/reports').then(response=>{if (!response.ok) throw Error();return response.json()}).then(data=>{
    report=data;activeExperiment(liveSelection);selectAgents();renderDecision();renderImportance();renderResults();
  }).catch(()=>{text('reportStatus','تعذّر تحميل نتائج الاختبارات المحفوظة. حدّث الصفحة للمحاولة مرة أخرى.')});
  function setNetwork(world) {
    const [p0, , p1] = world.phases || [];
    if (!p0 || !p1) return;
    for (const agent of Object.keys(names)) {
      const aps = world.approaches.filter(a => a.agent === agent);
      const green = p => aps.filter(a => /[Gg]/.test(p[a.links[0]])).map(a => a.name);
      const g0 = green(p0), g1 = green(p1);
      labels[agent] = {q:[g0.length ? 'طابور ' + g0.join(' و') : 'طابور ٠', g1.length ? 'طابور ' + g1.join(' و') : 'طابور ١ (مفيش مدخل متحكَّم فيه)'],
                       p:[g0.length ? 'أخضر ' + g0.join(' و') : 'المرحلة ٠', g1.length ? 'أخضر ' + g1.join(' و') : 'المرحلة ١ (أحمر للمدخل)']};
      if (agent === 'mesaha') {
        labels[agent].q[1] = 'طابور الحلقة قبل المساحة';
        labels[agent].p[1] = 'أحمر المساحة لأولوية الحلقة';
      }
    }
    renderDecision(); renderImportance();
  }
  let runId;
  return { setNetwork, update(state) {
    activeExperiment(state);
    if (state.runId !== runId) {
      runId = state.runId;
      freezeAt(null);
      lastKey = undefined;
    }
    const oldPolicy = latest?.[agent.value]?.policy;
    latest=state.decisions;
    if (report && oldPolicy !== latest?.[agent.value]?.policy) renderImportance();
    if (state.loading) {
      text('progressCount', '—');
      byId('tripProgress').value = 0;
      lastKey = undefined;
      if (source.value === 'live') renderDecision();
      return;
    }
    text('progressCount', number(state.arrived)+' من '+number(state.scheduled)+' عربية');
    byId('tripProgress').max=state.scheduled;byId('tripProgress').value=state.arrived;
    const key=latest?.tahrir?.time_s;
    if(key !== lastKey){lastKey=key;if(source.value==='live' && !frozen)renderDecision()}
  }};
})();
