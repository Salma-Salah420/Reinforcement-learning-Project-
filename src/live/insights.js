const dashboard = (() => {
  const byId = id => document.getElementById(id);
  const names = {bridge:'كوبري الجلاء', tahrir:'شارع التحرير', mesaha:'شارع المساحة', degaulle:'شارل ديجول'};
  const controllers = {dqn:'DQN', sarsa:'SARSA', fixed_time:'إشارات ثابتة', longest_queue:'أطول طابور'};
  const groups = {phase:'مرحلة الإشارة', queues:'طول الطوابير', timing:'التوقيت'};
  const features = {phase:'المرحلة', queue_0:'طابور ٠', queue_1:'طابور ١', green_seconds:'ثواني الأخضر', can_switch:'إمكانية التبديل'};
  const number = (value, digits=0) => Number(value).toLocaleString('ar-EG',{maximumFractionDigits:digits});
  const percent = value => number(100 * value,1) + '٪';
  const text = (id, value) => { byId(id).textContent = value; };
  let report, latest, lastKey;
  const source = byId('decisionSource'), agent = byId('decisionAgent'), scenario = byId('scenario');
  function selectAgents() {
    const previous = agent.value || 'tahrir';
    const ids = source.value === 'live' ? Object.keys(names) :
      (report?.examples || []).filter(x=>x.policy===source.value).map(x=>x.agent);
    agent.replaceChildren(...ids.map(id=>new Option(names[id],id)));
    if (ids.includes(previous)) agent.value = previous;
  }
  function renderDecision() {
    const id = agent.value;
    const record = source.value === 'live' ? latest?.[id] :
      report?.examples.find(r=>r.agent === id && r.policy === source.value);
    byId('decisionData').hidden = !record;
    byId('decisionLoading').hidden = Boolean(record);
    if (!record) return;
    const obs = record.observation;
    text('decisionTime', 'لحظة القرار · ' + number(record.time_s,1) + ' ث');
    text('actualDecision', (obs.phase === record.requested_action ? 'تثبيت المرحلة ' : 'تغيير إلى المرحلة ') + number(record.requested_action));
    text('execution', 'طلب الوكيل ' + number(record.requested_action) + '  ·  نفّذت البيئة ' + number(record.executed_action));
    text('queuePair', 'طابور ٠: ' + number(obs.queue_0) + '   ·   طابور ١: ' + number(obs.queue_1) + '   ·   الأخضر: ' + number(obs.green_seconds) + ' ث');
    const guard = {'minimum green':'الحد الأدنى لمدة الأخضر فرض استمرار المرحلة الحالية.', 'maximum green with opposing demand':'بلغ الأخضر مدته القصوى وفي الاتجاه المقابل عربيات منتظرة.'};
    text('guard', guard[record.timing_guard] || 'المرحلتان كانتا متاحتين وقت الاختيار.');
    const conditions = record.tree_rule.map(rule => {
      const [feature, op, value] = rule.split(' ');
      return features[feature] + (op === '>' ? ' أكبر من ' : ' أقل من أو يساوي ') + number(value,2);
    });
    text('treePath', conditions.join(' ← ') || 'الشجرة لها نتيجة واحدة.');
    text('treeResult','توقّع الشجرة: مرحلة ' + number(record.tree_phase) + ' · ' +
      (record.tree_agrees ? 'تطابق مع الوكيل' : 'اختلف عن الوكيل'));
    text('reward',record.reward === undefined ? '' : 'مكافأة الوكيل لهذه الخطوة: ' + number(record.reward,2));
  }
  function renderImportance() {
    if (!report) return;
    const policy = source.value === 'live' ? 'dqn' : source.value;
    const match = row => row.policy === policy && row.agent === agent.value;
    const rankings = report.importance.filter(match).sort((a,b)=>b.change_fraction-a.change_fraction);
    byId('rankings').replaceChildren(...rankings.map(row=>{
      const item=document.createElement('div'), label=document.createElement('span'), bar=document.createElement('progress');
      label.textContent = groups[row.group] + ' · ' + percent(row.change_fraction) + ' (' + number(row.eligible) + ' قرار مؤهل)';
      bar.max=1; bar.value=Number(row.change_fraction); item.append(label,bar);return item;
    }));
    const fit=report.fidelity.find(r=>match(r)&&r.subset==='two_choices');
    text('fidelity', fit ? 'لما المرحلتين كانوا متاحين، الشجرة وافقت ' + policy.toUpperCase() + ' في ' +
      percent(fit.fidelity) + ' من القرارات (' + number(fit.matches) + ' من ' + number(fit.n) + ').' : '');
  }
  function renderResults() {
    if (!report) return;
    byId('resultRows').replaceChildren(...report.evaluation.filter(r=>r.scenario===scenario.value).map(row=>{
      const tr=document.createElement('tr');
      for(const value of [controllers[row.controller],number(row.wait_seconds,2),percent(row.completion),
        number(row.arrived)+' / '+number(row.scheduled), number(row.unfinished),number(row.truncated_runs)]) {
        const cell=tr.insertCell();cell.textContent=value;
      }
      return tr;
    }));
  }
  source.onchange=()=>{selectAgents();renderDecision();renderImportance()};
  agent.onchange=()=>{renderDecision();renderImportance()};
  scenario.onchange=renderResults;
  selectAgents();
  fetch('/reports').then(response=>{if (!response.ok) throw Error();return response.json()}).then(data=>{
    report=data;selectAgents();renderDecision();renderImportance();renderResults();
  }).catch(()=>{text('reportStatus','تعذّر تحميل نتائج الاختبارات المحفوظة. حدّث الصفحة للمحاولة مرة أخرى.')});
  return { update(state) {
    latest=state.decisions;
    text('progressCount', number(state.arrived)+' من '+number(state.scheduled)+' عربية');
    byId('tripProgress').max=state.scheduled;byId('tripProgress').value=state.arrived;
    const key=latest?.tahrir?.time_s;
    if(key !== lastKey){lastKey=key;if(source.value==='live')renderDecision()}
  }};
})();