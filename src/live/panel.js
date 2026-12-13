(() => {
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const themeButton = byId('theme');
  const speed = byId('speed');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function setTheme(theme) {
    root.dataset.theme = theme;
    themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
  }
  try {
    if (localStorage.getItem('midan-theme') === 'dark') setTheme('dark');
  } catch { /* The session can still switch themes with storage disabled. */ }
  themeButton.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(theme);
    try { localStorage.setItem('midan-theme', theme); } catch { /* Session only. */ }
  });

  function fillSpeed() {
    const position = (speed.valueAsNumber - speed.min) / (speed.max - speed.min);
    speed.style.setProperty('--position', (position * 100) + '%');
  }
  speed.addEventListener('input', fillSpeed);

  const labels = {
    running: 'المحاكاة شغّالة',
    paused: 'متوقفة مؤقتًا',
    loading: 'جارٍ التحميل',
    offline: 'انقطع الاتصال',
    finished: 'اكتملت الرحلات',
    truncated: 'انتهى الوقت',
  };
  function setStatus(status) {
    if (root.dataset.state === status) return;
    root.dataset.state = status;
    byId('status').textContent = labels[status];
  }
  const live = byId('live');
  const errorObserver = new MutationObserver(() => {
    if (!live.hidden && (live.textContent.includes('اتصال') || live.textContent.includes('وقفت'))) {
      setStatus('offline');
    }
  });
  errorObserver.observe(live, {childList: true});

  let previous;
  byId('signalList').addEventListener('traffic-update', ({detail: state}) => {
    setStatus(state.loading ? 'loading' : state.truncated ? 'truncated' :
      state.finished ? 'finished' : state.paused ? 'paused' : 'running');
    if (previous?.speed !== state.speed) fillSpeed();
    if (state.scheduled !== previous?.scheduled || state.arrived !== previous?.arrived) {
      byId('percentage').textContent = state.scheduled
        ? Math.floor(100 * state.arrived / state.scheduled) + '%' : '—';
    }
    if (previous && state.runId === previous.runId && !state.loading && !reducedMotion.matches) {
      for (const id of ['active', 'arrived']) {
        if (previous[id] !== state[id]) byId(id).classList.add('changed');
      }
    }
    previous = state;
  });
  for (const counter of document.querySelectorAll('.numbers b')) {
    counter.addEventListener('animationend', () => counter.classList.remove('changed'));
  }

  const links = [...document.querySelectorAll('nav a')];
  const sections = links.map(link => document.querySelector(link.hash));
  const header = document.querySelector('header');
  function highlightSection() {
    const offset = header.offsetHeight + 60;
    const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const index = bottom ? sections.length - 1 : sections.findLastIndex(section => section.getBoundingClientRect().top <= offset);
    const selected = links[Math.max(0, index)];
    if (selected.hasAttribute('aria-current')) return;
    for (const link of links) link.removeAttribute('aria-current');
    selected.setAttribute('aria-current', 'location');
  }
  window.addEventListener('scroll', highlightSection, {passive: true});
  window.addEventListener('resize', highlightSection);
  highlightSection();

  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('revealed');
      reveal.unobserve(entry.target);
    }
  }, {threshold: .08});
  for (const section of document.querySelectorAll('.insight')) reveal.observe(section);
})();
