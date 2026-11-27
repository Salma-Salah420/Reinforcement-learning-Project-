const tracks = {bahr:'@BAHR@',hawet:'@HAWET@',heila:'@HEILA@',esheqt:'@ESHEQT@',cinema:'@CINEMA@',rahman:'@QURAN@'};
const audio = new Audio();
audio.preload = 'metadata';
const station = el('station'), volume = el('radioVolume');
const tuneButton = el('tuneButton'), tuneList = el('tuneList');
const choices = Array.from(station.options, (option, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('role','menuitemradio');
  button.tabIndex = -1;
  button.textContent = option.text;
  button.onclick = () => {
    if (station.selectedIndex !== index) {
      station.selectedIndex = index;
      station.dispatchEvent(new Event('change'));
    }
    showList(false);
    tuneButton.focus();
  };
  tuneList.append(button);
  return button;
});
function showList(open) {
  tuneList.hidden = !open;
  tuneButton.setAttribute('aria-expanded', String(open));
  if (open) choices[station.selectedIndex].focus();
}
tuneButton.onclick = () => showList(tuneList.hidden);
tuneButton.onkeydown = event => {
  if (['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault();
    showList(true);
  }
};
tuneList.onkeydown = event => {
  const index = choices.indexOf(document.activeElement);
  const destinations = {ArrowDown:(index+1)%choices.length,ArrowUp:(index+choices.length-1)%choices.length,Home:0,End:choices.length-1};
  if (Object.hasOwn(destinations,event.key)) {
    event.preventDefault();
    choices[destinations[event.key]].focus();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    showList(false);
    tuneButton.focus();
  }
};
document.addEventListener('pointerdown', event => {
  if (!tuneList.hidden && !el('tuner').contains(event.target)) showList(false);
});
document.addEventListener('focusin', event => {
  if (!tuneList.hidden && !el('tuner').contains(event.target)) showList(false);
});
function remember(key, value) {
  try { localStorage.setItem('midan-radio-' + key, value); } catch {}
}
function read(key) {
  try { return localStorage.getItem('midan-radio-' + key); } catch { return null; }
}
const savedVolume = read('volume');
if (savedVolume !== null && Number.isFinite(Number(savedVolume))) volume.value = savedVolume;
function level() {
  audio.volume = Number(volume.value) / 100;
  el('radioLevel').textContent = Number(volume.value).toLocaleString('ar-EG') + '٪';
}
function changeTrack() {
  audio.src = tracks[station.value];
  el('trackName').textContent = station.selectedOptions[0].text;
  choices.forEach((button,index)=>button.setAttribute('aria-checked',String(index===station.selectedIndex)));
  el('radioError').hidden = true;
  el('radioTime').textContent = '0:00 / 3:00';

}
async function playRadio() {
  try { await audio.play(); } catch (err) {
    if (err.name !== 'AbortError') el('radioError').hidden = false;
  }
}
function radioUI() {
  el('radioPlay').textContent = audio.paused ? 'تشغيل' : 'إيقاف مؤقت';
}
el('radioPlay').onclick = () => { if (audio.paused) playRadio(); else audio.pause(); };
station.onchange = () => { const resume = !audio.paused; changeTrack(); if (resume) playRadio(); };
volume.oninput = () => { level(); remember('volume', volume.value); };
audio.onplay = audio.onpause = radioUI;
audio.onended = () => {
  station.selectedIndex = (station.selectedIndex + 1) % station.length;
  changeTrack();
  playRadio();
};
let firstInteraction = true;
function startOnInteraction(event) {
  if (!firstInteraction || !event.isTrusted || event.target.closest?.('#exit')) return;
  firstInteraction = false;
  document.removeEventListener('click', startOnInteraction, true);
  document.removeEventListener('keydown', startOnInteraction, true);
  if (!event.target.closest?.('#radioPlay')) playRadio();
}
document.addEventListener('click', startOnInteraction, true);
document.addEventListener('keydown', startOnInteraction, true);
audio.ontimeupdate = () => {
  const t = Math.min(180, Math.floor(audio.currentTime));
  el('radioTime').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') + ' / 3:00';
};
el('exit').addEventListener('click', () => { audio.pause(); audio.currentTime = 0; });
level(); changeTrack();
