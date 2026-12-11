const APPROACH_IDS = ['tahrir_in_near', 'mesaha_in', 'degaulle_in_near', 'bridge_in'];
const SIGNALS = {
  g: ['أخضر', '#399877'],
  r: ['أحمر', '#e35d55'],
  u: ['أحمر وأصفر', '#eaa344'],
  y: ['أصفر', '#eeb641'],
  s: ['أحمر', '#e35d55'],
};

export function createDashboard(insights, signalList) {
  const rows = [];
  return {
    setNetwork(net) {
      insights.setNetwork(net);
      for (const id of APPROACH_IDS) {
        const approach = net.approaches.find(candidate => candidate.id === id);
        if (!approach) continue;
        const row = document.createElement('li');
        const state = document.createElement('span');
        const dot = document.createElement('i');
        const name = document.createElement('em');
        dot.setAttribute('aria-hidden', 'true');
        name.textContent = '—';
        state.append(dot, name);
        const street = document.createElement('b');
        street.textContent = approach.name;
        row.append(street, state);
        signalList.append(row);
        rows.push({link: approach.links[0], name, dot});
      }
    },
    update(state) {
      for (const {link, name, dot} of rows) {
        const signal = state.lightString?.[link]?.toLowerCase();
        const [text, color] = SIGNALS[signal] || ['—', '#a0aaa2'];
        name.textContent = text;
        dot.style.backgroundColor = color;
      }
      insights.update(state);
    },
  };
}
