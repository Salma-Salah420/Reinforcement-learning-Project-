const dashboard = (() => {
  const byId = id => document.getElementById(id);
  const names = {bridge:'كوبري الجلاء', tahrir:'شارع التحرير', mesaha:'شارع المساحة', degaulle:'شارل ديجول'};
  const controllers = {dqn:'DQN', sarsa:'SARSA', fixed_time:'إشارات ثابتة', longest_queue:'أطول طابور'};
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
    renderDecision();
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
    text('treePath', conditions.join(' ← ') || 'الشجرة لها نتيجة واحدة.');
    text('treeResult','توقّع الشجرة: ' + phaseName(record.tree_phase) + ' · ' +
      (record.tree_agrees ? '✓ الشجرة وافقت الوكيل' : '✗ الشجرة اختلفت عن الوكيل'));
    byId('treeResult').className = record.tree_agrees ? 'agree' : 'disagree';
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
    const number = (value, digits=0) => Number(value).toLocaleString('ar-EG',{maximumFractionDigits:digits});
    const percent = value => number(100 * value,1) + '٪';
    const results = report.evaluation.filter(row => row.scenario === scenario.value);
    const maxWait = Math.max(1, ...results.map(row => Number(row.wait_seconds)));
    const tbody = byId('resultRows');
    const columns = tbody.closest('table').querySelectorAll('thead th');
    tbody.replaceChildren(...results.map(row => {
      const tr = document.createElement('tr');
      const values = [controllers[row.controller], number(row.wait_seconds,2), percent(row.completion),
        number(row.arrived)+' / '+number(row.scheduled), number(row.unfinished), number(row.truncated_runs)];
      values.forEach((value, index) => {
        const cell = tr.insertCell();
        cell.textContent = value;
        cell.dataset.label = columns[index].textContent;
      });
      tr.cells[1].style.setProperty('--ratio', row.wait_seconds / maxWait);
      tr.cells[2].style.setProperty('--ratio', row.completion);
      return tr;
    }));
  }
  source.onchange=()=>{freezeAt(null);selectAgents();renderDecision();renderImportance()};
  agent.onchange=()=>{renderDecision();renderImportance()};
  scenario.onchange=renderResults;
  selectAgents();
  fetch('/reports').then(response=>{if (!response.ok) throw Error();return response.json()}).then(data=>{
    report=data;selectAgents();renderDecision();renderImportance();renderResults();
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
    if (state.runId !== runId) {
      runId = state.runId;
      freezeAt(null);
      lastKey = undefined;
    }
    latest=state.decisions;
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
