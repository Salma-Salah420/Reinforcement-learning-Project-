// The fitted tree predicts the proposal. SUMO may execute a different phase.
window.decisionVisuals = (() => {
  const el = id => document.getElementById(id);
  const featureNames = {phase:'Phase', can_switch:'Can switch', green_seconds:'Green (s)', queue_0:'Queue 0', queue_1:'Queue 1'};
  const ns = 'http://www.w3.org/2000/svg';
  function svg(parent, tag, attributes, label) {
    const item = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, value);
    if (label !== undefined) item.textContent = label;
    parent.append(item);
    return item;
  }
  function field(parent, title, value) {
    const item = document.createElement('div');
    const label = document.createElement('span');
    const output = document.createElement('b');
    label.textContent = title;
    output.textContent = value;
    output.dir = 'ltr';
    item.append(label, output);
    parent.append(item);
    return item;
  }

let current, full=false, lastTree, treeWidth, treeHeight, autoFit=true;
  const card=el('treeCard'), scroll=el('treeScroll'), slider=el('scaleTree');
  function zoomTree(){
    const chart=el('treeCanvas').querySelector('svg');
    if(!chart || !full)return;
    const zoom=slider.valueAsNumber;
    el('scaleValue').textContent=zoom+'%';
    chart.style.width=treeWidth*zoom/100+'px';
    chart.style.height=treeHeight*zoom/100+'px';
  }
  function fit(){
    if(!full || !treeHeight || !scroll.clientWidth || !scroll.clientHeight)return;
    autoFit=true;
    slider.value=Math.max(1,Math.min(165,Math.floor(100*Math.min((scroll.clientWidth-18)/treeWidth,(scroll.clientHeight-18)/treeHeight))));
    zoomTree();
    scroll.scrollTo(0,0);
  }
  slider.oninput=()=>{
    const before=el('treeCanvas').querySelector('svg')?.getBoundingClientRect();
    const view=scroll.getBoundingClientRect();
    autoFit=false;
    zoomTree();
    if(!before?.width)return;
    const chart=el('treeCanvas').querySelector('svg').getBoundingClientRect();
    const x=view.x+view.width/2,y=view.y+view.height/2;
    scroll.scrollBy((x-before.x)*chart.width/before.width+chart.x-x,(y-before.y)*chart.height/before.height+chart.y-y);
  };
  el('fitTree').onclick=fit;
  let drag;
  scroll.addEventListener('pointerdown',e=>{
    if(!full || e.pointerType!=='mouse' || e.button!==0)return;
    drag=[e.clientX,e.clientY,scroll.scrollLeft,scroll.scrollTop];scroll.setPointerCapture(e.pointerId);
  });
  scroll.addEventListener('pointermove',e=>{
    if(!drag)return;
    scroll.scrollTo(drag[2]+drag[0]-e.clientX,drag[3]+drag[1]-e.clientY);
  });
  scroll.addEventListener('lostpointercapture',()=>{drag=null});
  new ResizeObserver(()=>{if(full && autoFit)fit()}).observe(scroll);

  function drawTree() {
    if (!current) return;
    const {record, root, labels} = current;
    const host = el('treeCanvas');
    const hint = el('treeHint');
    host.replaceChildren();
    if (!root) {
      hint.textContent = 'في انتظار ملف الشجرة…';
      return;
    }
    const nodes = [];
    let leaves = 0, depth = 0;
    const obs = record.observation;
    // Collapse only off-path subtrees in focus mode. Full mode lays out every fitted leaf.
    function layout(model, level, selected, side) {
      const node = {model, level, selected, side, y: 34 + level * 82};
      nodes.push(node);
      depth = Math.max(depth, level);
      if (model.feature && (selected || full)) {
        const left = Number(obs[model.feature]) <= model.threshold;
        node.children = [layout(model.left, level+1, selected && left, 0),
                         layout(model.right, level+1, selected && !left, 1)];
        node.x = (node.children[0].x + node.children[1].x) / 2;
      } else {
        node.x = 76 + 152 * leaves++;
      }
      if (!full) node.x = level ? (side ? 306 : 102) : 204;
      return node;
    }
    const first = layout(root, 0, true);
    let width = 408;
    if (full) {
      // Pack sibling subtrees by their per-level outlines, keeping parents centred.
      function pack(node) {
        node.x=0;
        if (!node.children) return [[0,0]];
        const [a,b]=node.children.map(pack);
        let gap=152;
        for(let i=0;i<Math.min(a.length,b.length);i++)gap=Math.max(gap,152+a[i][1]-b[i][0]);
        function move(n,dx){n.x+=dx;n.children?.forEach(c=>move(c,dx))}
        move(node.children[0],-gap/2);move(node.children[1],gap/2);
        const bounds=[[0,0]];
        for(let i=0;i<Math.max(a.length,b.length);i++){
          const points=[...(a[i]||[]).map(x=>x-gap/2),...(b[i]||[]).map(x=>x+gap/2)];
          bounds.push([Math.min(...points),Math.max(...points)]);
        }
        return bounds;
      }
      pack(first);
      const origin=Math.min(...nodes.map(n=>n.x))-76;
      for(const n of nodes){n.x-=origin;n.y=34+n.level*106}
      width=Math.max(...nodes.map(n=>n.x))+76;
    }
    const height = 68 + depth * (full?106:82);
    const chart = svg(host, 'svg', {viewBox:'0 0 '+width+' '+height, role:'img',
      'aria-label':'Surrogate Decision Tree: ' + record.tree_rule.join(', ') + ' → Phase ' + record.tree_phase});
    treeWidth = width;
    treeHeight = height;
    if (full) zoomTree();
    chart.style.maxWidth = full ? 'none' : '490px';
    const labelAt = (x,y,value,cls) => svg(chart,'text',{x,y,class:cls,'text-anchor':'middle'},value);
    for (const node of nodes) {
      if (!node.children) continue;
      const {x,y} = node;
      for (const child of node.children) {
        const mid = (y+child.y)/2;
        const path = 'M'+x+' '+(y+21)+' V'+mid+' H'+child.x+' V'+(child.y-22);
        const selected = child.selected ? ' chosen' : '';
        svg(chart,'path',{d:path,class:'branch'+selected});
        const lx = child.x + (child.side ? 20 : -20);
        labelAt(lx,mid+4,child.side ? 'No' : 'Yes','fork'+selected);
      }
    }
    for (const node of nodes) {
      const {model, x, y, selected} = node;
      const leaf = !model.feature;
      const cls = (selected ? ' chosen' : '') + (leaf ? ' leaf' : '');
      const w = full ? 140 : 150;
      svg(chart, 'rect', {x:x-w/2,y:y-22,width:w,height:44,rx:11,class:'box'+cls});
      if (leaf) {
        labelAt(x,y+5,'Phase '+model.phase,'outcome'+cls);
      } else {
        labelAt(x,y-4,featureNames[model.feature]+' ≤ '+model.threshold,'condition'+cls);
        const value = Number(obs[model.feature]);
        const line = selected ? 'Value: '+value : full ? 'Split' : 'Other branch';
        labelAt(x,y+13,line,'reading'+cls);
      }
    }
    hint.textContent = 'الأخضر مسار الشجرة التقريبية. Yes لو الشرط اتحقق وNo لو ما اتحققش.';
    const outcome = el('treeResult');
    outcome.className = record.tree_agrees ? 'agree' : 'disagree';
    outcome.textContent = 'توقّع الشجرة P'+record.tree_phase+' · '+labels.p[record.tree_phase]+
      (record.tree_agrees ? '  ✓  متفق مع ' : '  ≠  مختلف عن ') + record.policy.toUpperCase();
    if (record.timing_guard) {
      el('treeResult').textContent = 'التوقيت فرض المرحلة P'+record.requested_action+'، والتوقع الخام للشجرة خارج تقييم الاختيارات الحرة.';
      el('treeResult').className = '';
    }
    if (full && (autoFit || lastTree!==root)) fit();
    lastTree=root;
  }
let savedFocus, screenY;
  function mode(value){
    full=value;
    autoFit=true;
    lastTree=null;
    card.classList.toggle('expanded',full);
    document.body.classList.toggle('in-tree',full);
    el('treeZoom').hidden=!full;
    el('fullTree').hidden=full;
    el('exitTree').hidden=!full;
    el('fullTree').setAttribute('aria-pressed',String(full));
    el('pathMode').setAttribute('aria-pressed',String(!full));
    drawTree();
    if(full){requestAnimationFrame(fit);el('exitTree').focus({preventScroll:true})}
  }
  function restore(){
    if(!full)return;
    mode(false);
    savedFocus?.focus({preventScroll:true});
    window.scrollTo({top:screenY,behavior:'instant'});
  }
  function closeTree(){
    if(document.fullscreenElement===card)document.exitFullscreen().catch(restore);
    else restore();
  }
  el('pathMode').onclick=closeTree;
  el('exitTree').onclick=closeTree;
  el('fullTree').onclick=()=>{
    savedFocus=el('fullTree');screenY=window.scrollY;
    mode(true);
    // The fixed layout also covers browsers that deny element fullscreen.
    if(document.fullscreenEnabled && card.requestFullscreen)
      card.requestFullscreen().catch(()=>{if(full)fit()});
  };
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement===card)fit();
    else if(full)restore();
  });
  document.addEventListener('keydown',e=>{
    if(!full)return;
    if(e.key==='Escape'){e.stopPropagation();closeTree()}
    if(e.key==='Tab'){
      const items=[el('pathMode'),el('exitTree'),el('fitTree'),slider,scroll];
      const idx=items.indexOf(document.activeElement);
      e.preventDefault();items[(idx+(e.shiftKey?-1:1)+items.length)%items.length].focus();
    }
  },true);
  new MutationObserver(()=>{if(full && el('decisionData').hidden)closeTree()})
    .observe(el('decisionData'),{attributes:true,attributeFilter:['hidden']});

  function rewardChart(record) {
    const plot = el('rewardPlot');
    plot.replaceChildren();
    const series = record.reward_history || [];
    el('reward').textContent = record.reward ?? '—';
    if (!series.length) {
      el('rewardNote').textContent = 'المثال المسجّل مفيهوش سجل Reward. اختار التشغيل الحالي لمتابعة آخر 30 قرار.';
      return;
    }
    const chart = svg(plot, 'svg', {viewBox:'0 0 440 154',role:'img','aria-label':'Reward · '+series.length+' steps'});
    const floor = Math.min(-4, 2*Math.floor(Math.min(...series.map(pair => pair[1]))/2));
    const px = i => 35 + 376*i/Math.max(1,series.length-1);
    const py = v => 15 + 106*v/floor;
    const defs = svg(chart,'defs',{});
    const gradient = svg(defs,'linearGradient',{id:'reward-fill',x2:'0%',y2:'100%'});
    for (const [offset,opacity] of [[0,.3],[1,.02]]) {
      svg(gradient,'stop',{offset,'stop-color':'currentColor','stop-opacity':opacity});
    }
    for (const v of [0,floor/2,floor]) {
      svg(chart,'path',{d:'M35 '+py(v)+' H411',class:'guide'});
      svg(chart,'text',{x:24,y:py(v)+4,'text-anchor':'end'},v);
    }
    const coords = series.map((pair,i)=>px(i)+','+py(pair[1])).join(' ');
    svg(chart,'polygon',{points:'35,121 '+coords+' '+px(series.length-1)+',121',fill:'url(#reward-fill)',stroke:'none'});
    svg(chart,'polyline',{points:coords,'stroke-width':2.6});
    const last = series.length-1;
    for (const i of new Set([0,Math.floor(last/2),last])) {
      svg(chart,'text',{x:px(i),y:145,'text-anchor':'middle'},series[i][0]+'s');
    }
    svg(chart,'circle',{cx:px(last),cy:py(series[last][1]),r:4.5,fill:'currentColor'});
    el('rewardNote').textContent = 'آخر '+series.length+' خطوة · كل 3 ثواني. الـReward هو سالب مجموع الطابورين بعد تنفيذ القرار. كل ما يقرب للصفر، عدد العربيات الواقفة بيقل.';
  }

  function render(record,root,labels) {
    current = {record,root,labels};
    const obs = record.observation;
    const phases = el('phasePair');
    phases.replaceChildren();
    field(phases,'Tree','P'+record.tree_phase);
    field(phases,record.policy.toUpperCase(),'P'+record.requested_action);
    field(phases,'Executed','P'+record.executed_action);
    el('execution').textContent = record.ring_override
      ? 'عدّلت قاعدة التفريغ طلب النموذج لخدمة الحلقة. الشجرة بتشرح الطلب الأصلي.'
      : record.requested_action !== record.executed_action
      ? 'البيئة رفضت التغيير.' : 'اتنفّذ قرار الوكيل زي ما هو.';
    const q = record.q_values;
    let note = q ? 'Q(0) = '+q[0].toFixed(3)+'   ·   Q(1) = '+q[1].toFixed(3) : '';
    if (record.visits) {
      note += '  ·  زيارات التدريب للفعلين ' + record.visits.join(' / ');
      if (!record.visits.some(Boolean) && !record.timing_guard)
        note += '  ·  خانة غير مزارة. عند التعادل اختار المرحلة الحالية.';
    }
    el('values').textContent = note;
    const facts = el('observations');
    facts.replaceChildren();
    field(facts,'Queue 0 · '+labels.q[0],obs.queue_0);
    field(facts,'Queue 1 · '+labels.q[1],obs.queue_1);
    field(facts,'Phase قبل القرار','P'+obs.phase);
    field(facts,'Green time',obs.green_seconds+' s');
    field(facts,'Can switch',obs.can_switch ? 'Yes' : 'No');
    const guard = {'minimum green':'لازم الأخضر يكمّل 9 ثواني قبل التبديل.',
      'maximum green with opposing demand':'الأخضر وصل 120 ثانية وفيه انتظار في الاتجاه التاني.'};
    el('guard').textContent = guard[record.timing_guard] || 'التوقيت بيسمح باختيار أي مرحلة.';
    drawTree();
    rewardChart(record);
  }
  return {render};
})();
