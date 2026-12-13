const SIGNALS = {
  g: 'أخضر',
  r: 'أحمر',
  u: 'أحمر وأصفر',
  y: 'أصفر',
};

export function createDashboard(insights, signalList) {
  const rows = [];
  return {
    setNetwork(net) {
      insights.setNetwork(net);
      rows.length = 0;
      signalList.replaceChildren();
      for (const approach of net.approaches) {
        const row = document.createElement('li');
        const state = document.createElement('span');
        const dot = document.createElement('i');
        const name = document.createElement('em');
        dot.setAttribute('aria-hidden', 'true');
        dot.append(document.createElement('small'));
        name.textContent = '—';
        state.append(dot, name);
        const street = document.createElement('b');
        street.textContent = approach.name;
        row.dataset.approach = approach.id;
        row.append(street, state);
        signalList.append(row);
        rows.push({link: approach.links[0], name, dot});
      }
    },
    update(state) {
      for (const {link, name, dot} of rows) {
        const value = state.lightString?.[link]?.toLowerCase();
        const signal = value === 's' ? 'r' : value || '';
        if (dot.dataset.light === signal) continue;
        name.textContent = SIGNALS[signal] || '—';
        dot.dataset.light = signal;
      }
      signalList.dispatchEvent(new CustomEvent('traffic-update', {detail: state}));
      insights.update(state);
    },
  };
}
