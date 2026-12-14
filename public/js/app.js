// All the Me That I Was: 2026 - v 00.13-c
// The journal: cover, two rails, six pages, the reading. Entries are saved in this browser only.
import { play, soundOn, setSound } from './sound.js';
import { SAMPLE_YEAR } from './sample.js';

const VERSION = 'v 00.13-c';
const CONSENT_KEY = 'themethatiwas-notice';
const STORE_KEY = 'themethatiwas-2026';
const MAX_DREAMS = 6;
const MAX_CHARS = 300;
const MAX_YEAR_CHARS = 1500;

const AREAS = [
  { id: 'mind', name: 'Mind & Spirit', short: 'Mind', covers: 'Thoughts, reflection, ideas, reading and learning' },
  { id: 'body', name: 'Body & Vitality', short: 'Body', covers: 'Health and fitness' },
  { id: 'kin', name: 'Kin & Connections', short: 'Kin', covers: 'Family and friends' },
  { id: 'hearth', name: 'Hearth & Home', short: 'Hearth', covers: 'Home, place, and the things you own' },
  { id: 'craft', name: 'Craft & Calling', short: 'Craft', covers: 'Work, interests, what you built or shipped' },
  { id: 'dreams', name: 'Dreams & Horizons', short: 'Dreams', covers: 'To have, to see, to do, to be' },
];
const LIFE_AREAS = AREAS.filter((a) => a.id !== 'dreams');

const LIFE_STOPS = [
  { id: 'jan', label: 'January', sub: 'where I started' },
  { id: 'year', label: 'The Year', sub: 'what happened' },
  { id: 'dec', label: 'December', sub: 'where I am now' },
];
const DREAM_STOPS = [
  { id: 'next', label: 'Next Year', sub: 'close at hand' },
  { id: 'five', label: 'Five Years', sub: 'within reach' },
  { id: 'someday', label: 'One Day', sub: 'on the horizon' },
];
const KINDS = [
  { id: 'have', label: 'To have', eg: 'a workshop of my own.' },
  { id: 'see', label: 'To see', eg: 'the northern lights.' },
  { id: 'do', label: 'To do', eg: 'walk the Bibbulmun end to end.' },
  { id: 'be', label: 'To be', eg: 'a patient teacher.' },
];
const READERS = { timekeeper: 'the Timekeeper', cartographer: 'the Cartographer' };
const LAST_WORD = {
  cartographer: '\u201CThat is exactly the sort of thing a Timekeeper would say.\u201D \u2014 your Cartographer',
  timekeeper: '\u201CNoted. Cartographers do wander off the point.\u201D \u2014 your Timekeeper',
};
const VOICE_NOTES = { timekeeper: 'Brisk and exact. The words first, the map after.', cartographer: 'Curious and visual. The map first, then the landmarks.' };

// ---------- state ----------
const blank = () => ({ version: 1, year: 2026, reader: null, areas: {}, dreams: [], readings: {} });
const own = load();
let data = own; // either the person's own year, or the invented sample
let current = { area: 'mind', stop: 0 };

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign(blank(), JSON.parse(raw));
  } catch (e) { /* storage unavailable: keep everything in memory */ }
  return blank();
}
let saveTimer;
function save() {
  if (data.sample) return; // the sample is never written to storage
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    let kept = true;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(own)); } catch (e) { kept = false; }
    noteSaved(kept);
  }, 250);
}
function noteSaved(kept) {
  const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const text = kept ? `Saved in this browser at ${time}` : 'This browser will not keep entries. Save to a file from the drawer.';
  for (const id of ['save-note', 'drawer-saved']) { const n = document.getElementById(id); if (n) n.textContent = text; }
  const note = document.getElementById('save-note');
  if (note) { note.classList.remove('pulse'); void note.offsetWidth; note.classList.add('pulse'); }
}
function areaData(id) {
  if (!data.areas[id]) data.areas[id] = { jan: { dial: 0, line: '' }, year: { text: '' }, dec: { dial: 0, line: '' } };
  return data.areas[id];
}
function stopHasEntry(areaId, stopId) {
  if (areaId === 'dreams') return data.dreams.some((d) => d.horizon === stopId);
  const a = data.areas[areaId];
  if (!a) return false;
  if (stopId === 'year') return a.year.text.trim().length > 0;
  return a[stopId].dial > 0 || a[stopId].line.trim().length > 0;
}
function areaHasEntry(areaId) {
  const stops = areaId === 'dreams' ? DREAM_STOPS : LIFE_STOPS;
  return stops.some((s) => stopHasEntry(areaId, s.id));
}

// ---------- tiny DOM helper ----------
function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) node.append(kid);
  return node;
}
const $ = (id) => document.getElementById(id);

// ---------- views ----------
const views = { cover: $('cover'), journal: $('journal'), reading: $('reading'), share: $('share') };
// Each screen is a step in the browser's history, so the phone's back button walks back through
// the journal (reading, then journal, then cover) instead of leaving the app.
let shown = null;
function show(name, fromHistory) {
  if (!fromHistory && shown && shown !== name) { try { history.pushState({ view: name }, ''); } catch (e) { /* ignore */ } }
  shown = name;
  for (const [k, v] of Object.entries(views)) v.hidden = k !== name;
  window.scrollTo(0, 0);
  if (name === 'journal') requestAnimationFrame(() => moveSprites(false));
  if (name === 'cover') {
    const started = Object.keys(own.areas).some((id) => { const a = own.areas[id]; return a.jan.dial || a.jan.line || a.year.text || a.dec.dial || a.dec.line; }) || own.dreams.length > 0;
    $('cover-continue').hidden = !(started && own.reader);
    const named = own.readings?.[own.reader]?.reading?.title || Object.values(own.readings || {})[0]?.reading?.title;
    $('cover-named').textContent = started && named ? named : '';
    $('choose-title').textContent = started && own.reader ? 'Or choose a reader afresh' : 'Who shall read your year?';
  }
}

// ---------- cover ----------
function openCover(useSample, reader) {
    data = useSample ? Object.assign(structuredClone(SAMPLE_YEAR), { readings: {} }) : own;
    data.reader = reader;
    save();
    play('open');
    current = { area: 'mind', stop: 0 };
    views.cover.classList.add('opening');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      views.cover.classList.remove('opening');
      openJournal();
    }, reduced ? 0 : 700);
}
document.querySelectorAll('.reader').forEach((btn) => btn.addEventListener('click', () => openCover(false, btn.dataset.reader)));
$('open-sample').addEventListener('click', () => openCover(true, 'cartographer'));
$('continue-year').addEventListener('click', () => openCover(false, own.reader));
$('leave-sample').addEventListener('click', () => { play('tap'); show('cover'); });
function openJournal() {
  readerLabel();
  $('sample-banner').hidden = !data.sample;
  // in the sample year no page sits blank, so Spout turns up of his own accord, once
  if (data.sample && !nudged) {
    setTimeout(() => {
      if (!data.sample || nudged || views.journal.hidden) return;
      nudged = true;
      spoutOffers(() => document.querySelector('#page .ask-btn')?.click(), 'It looks like you’re reading someone else’s diary. Would you like some help with that?');
    }, 5000);
  }
  renderAll();
  show('journal');
}
$('close-book').addEventListener('click', () => { play('tap'); show('cover'); });

// ---------- rails ----------
function currentStops() { return current.area === 'dreams' ? DREAM_STOPS : LIFE_STOPS; }

function renderStops() {
  const wrap = $('stops');
  wrap.replaceChildren(
    ...currentStops().map((s, i) =>
      el('button', {
        type: 'button', class: 'stop', role: 'tab', 'aria-selected': String(i === current.stop),
        onclick: () => go(current.area, i),
      },
        s.label, el('small', { text: s.sub }),
        stopHasEntry(current.area, s.id) ? el('span', { class: 'tick', 'aria-label': 'has an entry' }) : null)));
}
function renderTabs() {
  const wrap = $('tabs');
  wrap.replaceChildren(
    ...AREAS.map((a) =>
      el('button', {
        type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(a.id === current.area), 'aria-label': a.name,
        onclick: () => go(a.id, 0),
      },
        el('img', { src: `assets/medallion-${a.id}.webp`, alt: '', width: 42, height: 42 }),
        el('span', { class: 'tab-long', text: a.name }),
        el('span', { class: 'tab-short', text: a.short }),
        areaHasEntry(a.id) ? el('span', { class: 'tick', 'aria-label': 'has an entry' }) : null)));
}
function refreshTicks() { renderStops(); renderTabs(); }

function moveSprites(animate = true) {
  const time = $('sprite-time');
  const area = $('sprite-area');
  const stopBtn = $('stops').children[current.stop];
  const tabBtn = [...$('tabs').children][AREAS.findIndex((a) => a.id === current.area)];
  if (!stopBtn || !tabBtn) return;
  const phone = matchMedia('(max-width: 820px)').matches;
  for (const s of [time, area]) s.style.transitionDuration = animate ? '' : '0s';

  const stopsBox = $('stops');
  const tx = stopsBox.offsetLeft + stopBtn.offsetLeft + stopBtn.offsetWidth / 2 - time.offsetWidth / 2;
  time.style.transform = `translateX(${Math.round(tx)}px)`;

  const tabsBox = $('tabs');
  if (phone) {
    const ax = tabsBox.offsetLeft + tabBtn.offsetLeft + tabBtn.offsetWidth / 2 - area.offsetWidth / 2;
    area.style.transform = `translateX(${Math.round(ax)}px)`;
  } else {
    const ay = tabsBox.offsetTop + tabBtn.offsetTop + tabBtn.offsetHeight / 2 - area.offsetHeight / 2;
    area.style.transform = `translateY(${Math.round(ay)}px)`;
  }
  if (animate) {
    for (const s of [time, area]) { s.classList.remove('jaunt'); void s.offsetWidth; s.classList.add('jaunt'); }
  }
}
window.addEventListener('resize', () => moveSprites(false));
for (const id of ['sprite-time', 'sprite-area']) $(id).addEventListener('load', () => moveSprites(false));

// ---------- navigation ----------
function go(areaId, stopIndex, quiet) {
  if (!quiet) play('clunk');
  current = { area: areaId, stop: stopIndex };
  renderAll();
  moveSprites(true);
  $('page-title').focus?.();
}
function stepList() {
  const list = [];
  for (const a of AREAS) for (let i = 0; i < 3; i++) list.push({ area: a.id, stop: i });
  return list;
}
function stepIndex() { return stepList().findIndex((s) => s.area === current.area && s.stop === current.stop); }
$('prev-step').addEventListener('click', () => { const s = stepList()[stepIndex() - 1]; if (s) go(s.area, s.stop); });
$('next-step').addEventListener('click', () => {
  const s = stepList()[stepIndex() + 1];
  if (s) go(s.area, s.stop); else openReading();
});

// ---------- page ----------
function renderAll() {
  renderStops();
  renderTabs();
  renderPage();
}
function renderPage() {
  const area = AREAS.find((a) => a.id === current.area);
  $('page-medallion').src = `assets/medallion-${area.id}.webp`;
  $('page-title').textContent = area.name;
  $('page-title').tabIndex = -1;
  $('page-covers').textContent = area.covers;
  const body = $('page-body');
  body.replaceChildren(area.id === 'dreams' ? dreamsPanel() : lifePanel(area));
  const idx = stepIndex();
  $('prev-step').disabled = idx === 0;
  $('next-step').textContent = idx === stepList().length - 1 ? 'To the reading ▶' : 'Onward ▶';
}

function dial(legend, value, onChange) {
  const name = 'dial-' + Math.random().toString(36).slice(2);
  const studs = el('div', { class: 'dial-studs' });
  const paint = (v) => [...studs.children].forEach((lab, i) => {
    lab.classList.toggle('lit', i < v);
    lab.classList.toggle('chosen', i + 1 === v);
  });
  for (let n = 1; n <= 5; n++) {
    studs.append(el('label', {},
      el('input', { type: 'radio', name, value: n, checked: n === value, 'aria-label': `${n} of 5`,
        onchange: () => { onChange(n); paint(n); play('tick', n); refreshTicks(); } }),
      String(n)));
  }
  paint(value);
  return el('fieldset', { class: 'dial' },
    el('legend', { text: legend }),
    el('div', { class: 'dial-row' },
      studs, el('span', { class: 'dial-end', text: '1 is low ebb, 5 is full steam' })));
}
function textField(labelText, value, placeholder, onInput, multiline) {
  const max = multiline ? MAX_YEAR_CHARS : MAX_CHARS;
  const counter = el('span', { class: 'counter', text: `${value.length} / ${max}` });
  const grow = (box) => { if (multiline) { box.style.height = 'auto'; box.style.height = Math.max(box.scrollHeight + 2, 120) + 'px'; } };
  const input = el(multiline ? 'textarea' : 'input', {
    type: multiline ? null : 'text', maxlength: max, placeholder,
    oninput: (e) => { onInput(e.target.value); counter.textContent = `${e.target.value.length} / ${max}`; grow(e.target); save(); refreshTicksSoon(); },
  });
  input.value = value;
  if (multiline) requestAnimationFrame(() => grow(input));
  return el('label', { class: 'field-label' }, labelText, counter, input);
}

const TOPICS = {
  mind: ['Reading', 'Reflection', 'Faith or spirit', 'Ideas', 'Learning'],
  body: ['Health', 'Fitness', 'Sleep', 'Food', 'Energy'],
  kin: ['Family', 'Partner', 'Children', 'Parents', 'Friends', 'Community'],
  hearth: ['Home', 'Garden', 'Place', 'Belongings', 'Money', 'Rest'],
  craft: ['Work', 'Projects', 'Skills', 'Interests', 'Recognition'],
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// a closed drawer of shortcuts for people who would rather tap than face a blank box
function promptDrawer(area, box) {
  const insert = (starter) => {
    play('tap');
    const room = MAX_YEAR_CHARS - box.value.length;
    // a month and a topic can share a line: "In May, Family: ..."
    const joins = /(, |: )$/.test(box.value);
    const text = (box.value && !joins && !box.value.endsWith('\n') ? '\n' : '') + starter;
    if (text.length > room) { play('refuse'); return; }
    box.value += text;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.focus(); box.setSelectionRange(box.value.length, box.value.length);
  };
  const chip = (label, starter) => el('button', { type: 'button', class: 'chip-btn', onclick: () => insert(starter) }, label);
  return el('details', { class: 'prompts' },
    el('summary', { text: 'Prompts and shortcuts' }),
    el('p', { class: 'prompts-hint', text: 'Tap one to start a line, then finish it in your own words.' }),
    el('div', { class: 'chip-row', role: 'group', 'aria-label': 'Topics' }, TOPICS[area.id].map((t) => chip(t, `${t}: `))),
    el('div', { class: 'chip-row months', role: 'group', 'aria-label': 'Pin a month' }, MONTHS.map((m) => chip(m.slice(0, 3), `In ${m}, `))));
}
let tickTimer;
function refreshTicksSoon() {
  // repainting the rails on every keystroke would steal focus on some browsers; wait for a pause
  clearTimeout(tickTimer);
  tickTimer = setTimeout(() => {
    const active = document.activeElement;
    refreshTicks();
    moveSprites(false);
    active?.focus?.();
  }, 600);
}

// ---------- Spout, the over-helpful oil can: a parody of every assistant that ever interrupted you ----------
// He appears at most once a visit, blocks nothing, takes no for an answer, and goes to sulk in the Drawer.
const SPOUT_KEY = 'themethatiwas-spout';
const spout = $('spout');
let spoutTimer;
function spoutSulking() { try { return localStorage.getItem(SPOUT_KEY) === 'drawer'; } catch (e) { return false; } }
let spoutRefusedNow = false;
function spoutLeaves(line, sulk) {
  if (sulk) spoutRefusedNow = true;
  clearTimeout(spoutTimer);
  $('spout-actions').replaceChildren();
  $('spout-says').textContent = line;
  if (sulk) { try { localStorage.setItem(SPOUT_KEY, 'drawer'); } catch (e) { /* ignore */ } }
  spoutTimer = setTimeout(() => { spout.classList.remove('in'); setTimeout(() => { spout.hidden = true; }, 500); }, 2600);
}
function spoutBanished() { try { return localStorage.getItem(SPOUT_KEY) === 'banished'; } catch (e) { return false; } }
function spoutOffers(onYes, line, opts = {}) {
  if (spoutBanished() || !views.cover.hidden) return;   // the Drawer setting is the only thing he truly obeys
  if (spoutSulking() && !opts.uninvited) return;
  spout.hidden = false;
  requestAnimationFrame(() => spout.classList.add('in'));
  play('squeak');
  $('spout-says').textContent = line || 'It looks like you’re writing a year in review. Would you like some help with that?';
  $('spout-actions').replaceChildren(
    el('button', { type: 'button', class: 'brass-btn small', onclick: () => { play('tap'); spoutLeaves(opts.yesLine || `Splendid! I’ll fetch ${READERS[data.reader || 'timekeeper']}. They do the clever part.`, false); onYes(); } }, opts.yes || 'Go on, then'),
    el('button', { type: 'button', class: 'link-btn', onclick: () => { play('tap'); spoutLeaves(opts.noLine || 'Suit yourself. I’ll be in the Drawer if you need me. You won’t.', true); } }, opts.no || 'No thanks'));
  clearTimeout(spoutTimer);
  spoutTimer = setTimeout(() => spoutLeaves('I’ll just… be over here, then.', false), opts.linger || 10000);
}
// The annoying-helper joke, told once: in the sample year he comes back after the reading, even if he was
// sent away, to point out that this year is invented and offer to start the visitor's own.
let spoutReturned = false;
function spoutReturns() {
  if (spoutReturned || !data.sample) return;
  // He waits until the reading has been read: when its closing buttons scroll into view, or after 40 s.
  let fired = false;
  const arrive = () => {
    if (fired) return; fired = true;
    if (spoutReturned || !data.sample || views.reading.hidden) return;
    spoutReturned = true;
    const toldNo = spoutRefusedNow;
    const before = !toldNo && spoutSulking();
    spoutOffers(() => show('cover'),
      toldNo ? 'I know, I know. You said no. But this year belongs to somebody I made up. Shall I show you how to start one that’s yours?'
      : before ? 'Yes, you sent me to the Drawer last time. I got out. This year is invented, for show. Shall I show you how to start one that’s yours?'
             : 'A word from your oil can: this year is invented, for show. Shall I show you how to start one that’s yours?',
      { uninvited: true, yes: 'Show me', no: (toldNo || before) ? 'I told you to go away, Spouty!' : 'No thanks, Spouty', linger: 14000,
        yesLine: 'Splendid! Pick a reader on the cover and the journal is all yours.',
        noLine: (toldNo || before) ? 'Going! Going. You only had to say so twice.' : 'Suit yourself. I’ll be in the Drawer if you need me. You won’t.' });
  };
  setTimeout(arrive, 40000);
  setTimeout(() => {
    const end = document.querySelector('#reading-text .reading-actions');
    if (!end || !('IntersectionObserver' in window)) return;
    const watch = new IntersectionObserver((seen) => {
      if (seen.some((s) => s.isIntersecting)) { watch.disconnect(); setTimeout(arrive, 1500); }
    });
    watch.observe(end);
  }, 4000);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !spout.hidden) spoutLeaves('Suit yourself. I’ll be in the Drawer if you need me. You won’t.', true); });

// ---------- ask me: the reader puts one question to you about the page in front of you ----------
const askedHere = {}; // questions asked on each page, kept for this visit only
let nudged = false;
function askBox(areaId, stopId) {
  const key = `${data.sample ? 'sample' : 'own'}/${areaId}/${stopId}`;
  const who = data.reader || 'timekeeper';
  const name = READERS[who].replace(/^the/, 'The');
  const bubble = el('p', { class: 'ask-bubble', role: 'status' });
  const btn = el('button', { type: 'button', class: 'brass-btn small ask-btn' });
  const extra = el('span', {});
  const label = () => { btn.textContent = askedHere[key]?.length ? 'Ask me another' : `Ask me, ${name.replace('The ', '')}`; };
  const say = (text, cls) => { bubble.textContent = text; bubble.className = 'ask-bubble has ' + (cls || ''); };
  if (askedHere[key]?.length) say(askedHere[key].at(-1));
  label();
  const run = async () => {
    extra.replaceChildren();
    btn.disabled = true;
    say(`${name} considers the page...`, 'thinking');
    try {
      const res = await fetch('/api/ask', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reader: who, area: areaId, stop: stopId,
          areas: areaId === 'dreams' ? data.areas : { [areaId]: data.areas[areaId] },
          dreams: areaId === 'dreams' ? data.dreams : [], asked: askedHere[key] || [] }),
      });
      const body = res.status === 429 ? { ok: false, error: `${name} needs a minute to think. Try again shortly.` } : await res.json();
      if (!body.ok) throw new Error(body.error || `${name} is lost for words.`);
      (askedHere[key] = askedHere[key] || []).push(body.question);
      say(body.question);
      play('clunk');
      const box = bubble.closest('section')?.querySelector('textarea, input[type="text"]');
      box?.focus({ preventScroll: true });
    } catch (err) {
      play('refuse');
      say(err instanceof TypeError || err instanceof SyntaxError ? `${name} could not be reached. Check your connection and ask again.` : err.message, 'thinking');
    }
    btn.disabled = false;
    label();
  };
  btn.addEventListener('click', () => {
    play('tap');
    if (hasConsent() || data.sample) return run();
    say(NOTICE, 'notice');
    extra.replaceChildren(el('button', { type: 'button', class: 'brass-btn small', onclick: () => { try { localStorage.setItem(CONSENT_KEY, 'yes'); } catch (e) { /* ignore */ } run(); } }, 'I understand. Ask me'));
  });
  // one knowing offer per visit if a page sits blank; it never repeats and never blocks
  setTimeout(() => {
    const box = bubble.closest('section')?.querySelector('textarea, input[type="text"]');
    if (nudged || !bubble.isConnected || bubble.classList.contains('has') || !box || box.value) return;
    nudged = true;
    spoutOffers(() => { if (btn.isConnected) btn.click(); });
  }, 14000);
  return el('div', { class: 'ask' },
    el('img', { class: 'ask-portrait', src: `assets/portrait-${who}.webp`, alt: '', width: 52, height: 52 }),
    el('div', { class: 'ask-body' }, bubble, el('div', { class: 'ask-actions' }, btn, extra)));
}

function lifePanel(area) {
  const d = areaData(area.id);
  const stop = LIFE_STOPS[current.stop];
  const wrap = el('section', {});
  if (stop.id === 'jan') {
    wrap.append(
      el('h2', { class: 'stop-heading', text: 'January: where I started' }),
      el('p', { class: 'prompt', text: `Cast your mind back to the start of the year. How did ${area.name.toLowerCase()} stand?` }),
      dial('Set the dial for January', d.jan.dial, (n) => { d.jan.dial = n; save(); }),
      textField('One line on where the year began', d.jan.line, 'For instance: tired, and three projects behind.', (v) => { d.jan.line = v; }));
  } else if (stop.id === 'year') {
    wrap.append(
      el('h2', { class: 'stop-heading', text: 'The Year: what happened' }),
      el('p', { class: 'prompt', text: 'What did you ship, read, learn or live through here? A few plain lines will do.' }),
      textField('What happened', d.year.text, 'The moments that mattered, in your own words. Write as much as you like.', (v) => { d.year.text = v; }, true));
    wrap.append(promptDrawer(area, wrap.querySelector('textarea')));
  } else {
    wrap.append(
      el('h2', { class: 'stop-heading', text: 'December: where I am now' }),
      el('p', { class: 'prompt', text: `And today? Where does ${area.name.toLowerCase()} stand as the year closes?` }),
      dial('Set the dial for December', d.dec.dial, (n) => { d.dec.dial = n; save(); }),
      textField('One line on where things stand', d.dec.line, 'For instance: steadier, with one thing finished.', (v) => { d.dec.line = v; }));
  }
  const ask = askBox(area.id, stop.id);
  const drawerEl = wrap.querySelector('.prompts');
  if (drawerEl) wrap.insertBefore(ask, drawerEl); else wrap.append(ask);
  return wrap;
}

function dreamsPanel() {
  const stop = DREAM_STOPS[current.stop];
  const mine = data.dreams.filter((d) => d.horizon === stop.id);
  const wrap = el('section', {});
  wrap.append(
    el('h2', { class: 'stop-heading', text: `${stop.label}: ${stop.sub}` }),
    el('p', { class: 'prompt', text: 'A look back means more beside a look forward. What do you hope to have, to see, to do or to be?' }));

  if (mine.length) {
    wrap.append(el('ul', { class: 'dream-list' }, mine.map((d) =>
      el('li', { class: 'dream' },
        el('span', { class: 'dream-kind', text: KINDS.find((k) => k.id === d.kind).label }),
        el('span', {}, d.text, d.area ? el('span', { class: 'dream-area', text: AREAS.find((a) => a.id === d.area).name }) : null),
        el('button', { type: 'button', class: 'dream-remove', 'aria-label': `Remove dream: ${d.text}`,
          onclick: () => { data.dreams = data.dreams.filter((x) => x !== d); play('tap'); save(); renderAll(); moveSprites(false); } }, '×')))));
  } else {
    wrap.append(el('p', { class: 'empty-note', text: 'No dreams set down for this horizon yet.' }));
  }

  wrap.append(askBox('dreams', stop.id));

  if (data.dreams.length >= MAX_DREAMS) {
    wrap.append(el('p', { class: 'empty-note', text: `The journal holds ${MAX_DREAMS} dreams. Remove one to add another.` }));
    return wrap;
  }
  const kindName = 'kind-' + stop.id;
  const text = el('input', { type: 'text', maxlength: 140, placeholder: `For instance: ${KINDS[2].eg}`, 'aria-label': 'The dream' });
  const areaSel = el('select', { 'aria-label': 'Which part of life does it serve? Optional.' },
    el('option', { value: '', text: 'No one part in particular' }),
    LIFE_AREAS.map((a) => el('option', { value: a.id, text: a.name })));
  const add = () => {
    const kind = wrap.querySelector(`input[name="${kindName}"]:checked`)?.value || 'do';
    const value = text.value.trim();
    if (!value) { play('refuse'); text.focus(); return; }
    play('tick', 4);
    data.dreams.push({ kind, horizon: stop.id, area: areaSel.value || null, text: value });
    save(); renderAll(); moveSprites(false);
  };
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  wrap.append(el('div', { class: 'dream-form' },
    el('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Kind of dream' },
      KINDS.map((k, i) => el('label', {}, el('input', { type: 'radio', name: kindName, value: k.id, checked: i === 2,
        onchange: () => { text.placeholder = `For instance: ${k.eg}`; } }), k.label))),
    el('label', { class: 'field-label' }, 'The dream', text),
    el('div', { class: 'dream-form-row' },
      el('label', { class: 'field-label' }, 'Serves which part of life? (optional)', areaSel),
      el('button', { type: 'button', class: 'brass-btn', onclick: add }, 'Set it down'))));
  return wrap;
}

// ---------- the reading ----------
const MOVES = { advanced: ['▲', 'Advanced'], held: ['●', 'Held'], slipped: ['▼', 'Slipped'], unclear: ['?', 'Unclear'] };
const ALIGNS = { towards: ['→', 'Moved towards'], untouched: ['○', 'Untouched'], away: ['←', 'Moved away'] };
const NOTICE = 'Your entries are kept in this browser only. When you ask for a reading, your words are sent to an AI model to write it and are not stored afterwards. Leave out anything you would not want processed that way. The reading is a reflection on what you wrote. It is not medical, financial or psychological advice.';

$('turn-key').addEventListener('click', () => { play('key'); openReading(); });
$('back-to-journal').addEventListener('click', () => { play('tap'); show('journal'); });

function sigOf(book) {
  // blank pages do not count, so merely visiting a page never changes the signature
  const areas = {};
  for (const a of LIFE_AREAS) { const d = book.areas[a.id]; if (d && (d.jan.dial || d.jan.line || d.year.text || d.dec.dial || d.dec.line)) areas[a.id] = d; }
  return JSON.stringify([areas, book.dreams]);
}
function signature() { return sigOf(data); }
const SAMPLE_SIG = sigOf(SAMPLE_YEAR);
function hasConsent() { try { return localStorage.getItem(CONSENT_KEY) === 'yes'; } catch (e) { return false; } }
function otherReader() { return data.reader === 'timekeeper' ? 'cartographer' : 'timekeeper'; }
function readerLabel() {
  // the reader is always shown by face and by name, so "your reader" is never a mystery
  const who = data.reader || 'timekeeper';
  for (const id of ['masthead-reader', 'reading-reader']) {
    const chip = $(id);
    chip.querySelector('img').src = `assets/portrait-${who}.webp`;
    chip.querySelector('b').textContent = READERS[who].replace(/^the /, 'The ');
    chip.setAttribute('aria-label', `Your reader is ${READERS[who]}. Open the Drawer to change.`);
  }
}

function openReading() {
  $('reading-page').classList.toggle('reader-timekeeper', data.reader === 'timekeeper');
  $('reading-page').classList.remove('loading');
  readerLabel();
  const who = data.reader || 'timekeeper';
  $('reading-portrait').src = `assets/portrait-${who}.webp`;
  $('reading-title').textContent = `${READERS[who].replace(/^the/, 'The')}\u2019s Reading`;
  $('reading-voice').textContent = VOICE_NOTES[who];
  $('web-wrap').replaceChildren(celestialWeb());
  show('reading');
  const out = $('reading-text');
  const filled = LIFE_AREAS.filter((a) => areaHasEntry(a.id));
  const saved = data.readings?.[data.reader];
  if (saved && saved.sig === signature()) return renderReading(saved.reading, false);
  if (!filled.length) {
    return out.replaceChildren(
      el('p', { class: 'pending', text: `The journal is still blank. Set a dial or write a line in at least one life area, and ${READERS[data.reader || 'timekeeper']} will have something to read.` }),
      el('div', { class: 'reading-actions' }, el('button', { type: 'button', class: 'brass-btn', onclick: () => { show('journal'); go('mind', 0); } }, 'Open the first page')));
  }
  if (!hasConsent() && !data.sample) {
    return out.replaceChildren(
      el('h2', { text: 'Before the first reading' }),
      el('p', { class: 'pending notice', text: NOTICE }),
      el('div', { class: 'reading-actions' },
        el('button', { type: 'button', class: 'brass-btn', onclick: () => { try { localStorage.setItem(CONSENT_KEY, 'yes'); } catch (e) { /* ignore */ } play('key'); requestReading(); } }, 'I understand. Read my year')));
  }
  requestReading();
}

async function requestReading(live) {
  const out = $('reading-text');
  const reader = data.reader || 'timekeeper';
  const book = data;
  const who = READERS[reader].replace(/^the/, 'The');
  const steps = [`${who} opens your journal...`,
    ...LIFE_AREAS.filter((a) => areaHasEntry(a.id)).map((a) => `Reading ${a.name}...`),
    book.dreams.length ? 'Setting your dreams beside the year...' : 'Looking over the whole year...',
    'Weighing what helped what...', 'Choosing the words...', 'Nearly there. A careful reading takes a moment...'];
  const line = el('p', { text: steps[0] });
  out.replaceChildren(el('div', { class: 'turning', role: 'status' }, el('img', { src: 'assets/key.webp', alt: '', width: 70, height: 74 }), line));
  $('reading-page').classList.add('loading'); // the map steps aside so the turning key is always in view
  window.scrollTo(0, 0);
  let step = 0;
  const ticker = setInterval(() => { step = Math.min(step + 1, steps.length - 1); line.textContent = steps[step]; if (step < steps.length - 1) play('tick', 1 + (step % 5)); }, 2600);
  const done = () => { clearInterval(ticker); $('reading-page').classList.remove('loading'); };
  try {
    // the untouched sample year is read once by the model and then kept, so it opens at once
    const kept = book.sample && !live && sigOf(book) === SAMPLE_SIG;
    const res = kept ? await fetch(`/api/reading?reader=${reader}`) : await fetch('/api/reading', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reader, areas: book.areas, dreams: book.dreams }),
    });
    const body = res.status === 429 ? { ok: false, error: 'The engine needs a minute to cool. Try again shortly.' } : await res.json();
    if (!body.ok) throw new Error(body.error || 'The engine stalled.');
    book.readings = book.readings || {};
    book.readings[reader] = { sig: sigOf(book), reading: body.reading };
    save();
    done();
    if (data === book && data.reader === reader && !views.reading.hidden) renderReading(body.reading, true);
  } catch (err) {
    done();
    play('refuse');
    const message = err instanceof TypeError || err instanceof SyntaxError ? 'The engine could not be reached. Check your connection and turn the key again.' : err.message;
    out.replaceChildren(
      el('p', { class: 'pending', role: 'alert', text: message }),
      el('div', { class: 'reading-actions' }, el('button', { type: 'button', class: 'brass-btn', onclick: () => { play('key'); requestReading(live); } }, 'Turn the key again')));
  }
}

// Spout's plain version: the same year in everyday words, for anyone the readers' manner loses.
const plainKept = {}; // this visit only
const TONE_ASK = { plain: 'Back to plain', harder: 'Push me harder', kinder: 'Go easier on me' };
const TONE_NAME = { plain: 'Straight from the can', harder: 'Straight from the can, and harder', kinder: 'Straight from the can, and gentler' };
function plainBox() {
  const book = data;
  const art = document.querySelector('#spout .spout-art').cloneNode(true);
  art.setAttribute('class', 'can-art'); art.setAttribute('width', '46'); art.setAttribute('height', '46');
  const body = el('div', { class: 'can-body' });
  const offer = () => body.replaceChildren(
    el('p', { class: 'can-label', text: 'Spout, the oil can' }),
    el('p', { text: 'Readers do go on. Want the same thing in plain words?' }),
    el('div', { class: 'can-actions' }, el('button', { type: 'button', class: 'brass-btn small', onclick: () => ask('plain') }, 'Straight from the can')));
  const showPlain = (tone, text) => body.replaceChildren(
    el('p', { class: 'can-label', text: TONE_NAME[tone] }),
    ...text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((t) => el('p', { text: t })),
    el('div', { class: 'can-actions' }, ...Object.keys(TONE_ASK).filter((t) => t !== tone)
      .map((t) => el('button', { type: 'button', class: 'brass-btn small quiet', onclick: () => ask(t) }, TONE_ASK[t]))),
    el('p', { class: 'can-note', text: 'Spout’s plain version, composed by the same AI model from the same words.' }));
  const ask = async (tone) => {
    play('squeak');
    const key = `${sigOf(book)}/${tone}`;
    if (plainKept[key]) { showPlain(tone, plainKept[key]); return; }
    body.replaceChildren(el('p', { class: 'can-label', text: 'Spout' }), el('p', { class: 'can-wait', role: 'status', text: 'One moment. Unscrewing the lid…' }));
    try {
      const kept = book.sample && sigOf(book) === SAMPLE_SIG;
      const res = kept ? await fetch(`/api/reading?voice=spout&tone=${tone}`) : await fetch('/api/reading', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ voice: 'spout', tone, areas: book.areas, dreams: book.dreams }),
      });
      const got = res.status === 429 ? { ok: false, error: 'I need a minute to cool down. Try me again shortly.' } : await res.json();
      if (!got.ok || !got.text) throw new Error(got.error || 'I jammed. Try me again.');
      plainKept[key] = got.text;
      play('arrive');
      showPlain(tone, got.text);
    } catch (err) {
      play('refuse');
      body.replaceChildren(el('p', { class: 'can-label', text: 'Spout' }),
        el('p', { role: 'alert', text: err instanceof TypeError || err instanceof SyntaxError ? 'I could not reach the engine. Check your connection and try me again.' : err.message }),
        el('div', { class: 'can-actions' }, el('button', { type: 'button', class: 'brass-btn small quiet', onclick: () => ask(tone) }, 'Try again')));
    }
  };
  offer();
  return el('section', { class: 'can', 'aria-live': 'polite' }, art, body);
}
function renderReading(r, fresh) {
  if (fresh) play('arrive');
  spoutReturns();
  const out = $('reading-text');
  const kids = [];
  if (r.title) kids.push(el('p', { class: 'year-title' }, el('span', { text: r.title })));
  kids.push(el('p', { class: 'headline', text: r.headline }));
  // the other reader leans in a moment later, unasked
  const aside = r.aside ? el('aside', { class: 'lean-in', hidden: true },
    el('img', { src: `assets/portrait-${otherReader()}.webp`, alt: '', width: 44, height: 44 }),
    el('div', {}, el('p', { class: 'lean-label', text: `${READERS[otherReader()].replace(/^the/, 'The')} wants a word with you` }), el('p', { text: r.aside }),
      el('p', { class: 'lean-note', text: LAST_WORD[data.reader || 'timekeeper'] }))) : null;
  if (aside) {
    kids.push(aside);
    setTimeout(() => { if (aside.isConnected) { aside.hidden = false; if (fresh) play('tick', 5); } }, fresh ? 3200 : 900);
  }
  if (!r.thin) kids.push(plainBox());
  if (r.areas.length) {
    kids.push(el('h2', { text: 'The year, area by area' }),
      el('ul', { class: 'findings' }, r.areas.map((a) => {
        const [mark, word] = MOVES[a.movement] || MOVES.unclear;
        const area = AREAS.find((x) => x.id === a.id);
        return el('li', {},
          el('span', { class: `badge move-${a.movement}` }, el('span', { 'aria-hidden': 'true', text: mark + ' ' }), word),
          el('strong', { text: area ? area.name : a.id }), el('span', { class: 'finding-text', text: a.reading }));
      })));
  }
  if (r.dreams.length) {
    kids.push(el('h2', { text: 'Your dreams, beside the year' }),
      el('ul', { class: 'findings' }, r.dreams.map((d) => {
        const dream = data.dreams[d.number - 1];
        const [mark, word] = ALIGNS[d.alignment] || ALIGNS.untouched;
        return el('li', {},
          el('span', { class: `badge align-${d.alignment}` }, el('span', { 'aria-hidden': 'true', text: mark + ' ' }), word),
          el('strong', { text: dream ? dream.text : `Dream ${d.number}` }), el('span', { class: 'finding-text', text: d.evidence }));
      })));
  }
  const notes = [['Grew', r.fed], ['Neglected', r.starved], ['Unspoken', r.unspoken]].filter(([, t]) => t);
  if (notes.length) {
    kids.push(el('h2', { text: 'Across the whole' }),
      el('dl', { class: 'notes' }, notes.flatMap(([k, t]) => [el('dt', { text: k }), el('dd', { text: t })])));
  }
  if (r.carry) kids.push(el('h2', { text: 'To carry into next year' }), el('p', { class: 'carry', text: r.carry }));
  if (r.wager) kids.push(el('div', { class: 'wager' },
    el('span', { class: 'seal', 'aria-hidden': 'true', text: String(data.year + 1) }),
    el('div', {}, el('h2', { text: `${READERS[data.reader || 'timekeeper'].replace(/^the/, 'The')}\u2019s wager for ${data.year + 1}` }), el('p', { text: r.wager }),
      el('p', { class: 'wager-note', text: 'It is sealed into your journal. Save your year to a file and open it next December to see who was right.' }))));
  const other = otherReader();
  kids.push(
    el('div', { class: 'reading-actions' },
      data.sample
        ? el('button', { type: 'button', class: 'brass-btn', onclick: () => { play('open'); show('cover'); } }, 'Start my own year')
        : el('button', { type: 'button', class: 'brass-btn', onclick: () => $('save-file').click() }, 'Save my year to a file'),
      el('button', { type: 'button', class: 'brass-btn quiet', onclick: () => { play('clunk'); data.reader = other; save(); openReading(); } }, `Hear it from ${READERS[other]}`),
      el('button', { type: 'button', class: 'brass-btn quiet', onclick: () => { play('clunk'); openShare(); } }, data.sample ? 'Share this year' : 'Share my year'),
      el('button', { type: 'button', class: 'brass-btn quiet', onclick: () => { play('key'); delete data.readings[data.reader]; requestReading(true); } }, data.sample ? 'Read it again, live' : 'Read it again')),
    el('p', { class: 'reading-foot', text: data.sample ? 'This year is invented, so there is nothing of yours to keep here. Start your own and it can be saved to a file. ' : 'Your year and this reading are kept in this browser. A saved file holds both, for next December or another device. ' }),
    el('p', { class: 'reading-foot', text: 'A reflection on what you wrote, composed by an AI model. Not medical, financial or psychological advice.' }));
  out.replaceChildren(...kids);
  if (fresh) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    out.classList.remove('fresh'); void out.offsetWidth; out.classList.add('fresh');
  }
}

// ---------- the share card: how my year panned out ----------
let sharePicks = null;
$('back-to-reading').addEventListener('click', () => { play('tap'); show('reading'); });

function openShare() {
  const saved = data.readings?.[data.reader];
  if (!saved) return;
  const r = saved.reading;
  // health stays off the card unless the person ticks it
  sharePicks = { headline: true, carry: Boolean(r.carry), wager: Boolean(r.wager), whole: false, areas: {}, dreams: {} };
  for (const a of r.areas) sharePicks.areas[a.id] = a.id !== 'body';
  for (const d of r.dreams) sharePicks.dreams[d.number] = data.dreams[d.number - 1]?.area !== 'body';
  const box = (label, get, set, note) => el('label', { class: 'pick-row' },
    el('input', { type: 'checkbox', checked: get(), onchange: (e) => { set(e.target.checked); play('tick', e.target.checked ? 4 : 2); paintCard(r); } }),
    el('span', {}, label, note ? el('small', { text: note }) : null));
  $('share-picker').replaceChildren(...[
    el('h2', { text: 'Choose what to show' }),
    el('p', { class: 'prompt', text: 'Only what you tick goes on the card. Body & Vitality starts unticked.' }),
    box('The headline', () => sharePicks.headline, (v) => { sharePicks.headline = v; }, 'It speaks of the whole year, so read it before you share it.'),
    el('h3', { text: 'Life areas' }),
    r.areas.map((a) => box(AREAS.find((x) => x.id === a.id)?.name || a.id, () => sharePicks.areas[a.id], (v) => { sharePicks.areas[a.id] = v; })),
    r.dreams.length ? el('h3', { text: 'Dreams' }) : null,
    r.dreams.map((d) => box(data.dreams[d.number - 1]?.text || `Dream ${d.number}`, () => sharePicks.dreams[d.number], (v) => { sharePicks.dreams[d.number] = v; })),
    el('h3', { text: 'And' }),
    (r.fed || r.starved || r.unspoken) ? box('Across the whole', () => sharePicks.whole, (v) => { sharePicks.whole = v; }, 'What grew, what was neglected, what went unspoken. It may mention any area.') : null,
    r.carry ? box('The question to carry forward', () => sharePicks.carry, (v) => { sharePicks.carry = v; }) : null,
    r.wager ? box(`The wager for ${data.year + 1}`, () => sharePicks.wager, (v) => { sharePicks.wager = v; }) : null].flat().filter(Boolean));
  paintCard(r);
  show('share');
}

function cardParts(r) {
  const areas = r.areas.filter((a) => sharePicks.areas[a.id]);
  const dreams = r.dreams.filter((d) => sharePicks.dreams[d.number]);
  const notes = sharePicks.whole ? [['Grew', r.fed], ['Neglected', r.starved], ['Unspoken', r.unspoken]].filter(([, t]) => t) : [];
  return { areas, dreams, notes };
}
function paintCard(r) {
  const { areas, dreams, notes } = cardParts(r);
  const who = READERS[data.reader] || 'the Timekeeper';
  const shown = LIFE_AREAS.filter((a) => sharePicks.areas[a.id] && ((data.areas[a.id]?.jan?.dial || 0) > 0 || (data.areas[a.id]?.dec?.dial || 0) > 0));
  const kids = [
    el('p', { class: 'card-kicker', text: 'All the Me That I Was' }),
    el('h2', { class: 'card-title', text: `How my ${data.year} panned out` }),
    el('p', { class: 'card-reader', text: `As read by ${who}` })];
  if (sharePicks.headline && r.title) kids.push(el('p', { class: 'year-title' }, el('span', { text: r.title })));
  if (sharePicks.headline) kids.push(el('p', { class: 'headline', text: r.headline }));
  if (shown.length >= 3) kids.push(el('div', { class: 'web-wrap card-web' }, celestialWeb({ areas: shown, links: false })),
    el('p', { class: 'web-legend' }, el('span', { class: 'swatch jan' }), ' January ', el('span', { class: 'swatch dec' }), ' December'));
  if (areas.length) kids.push(el('ul', { class: 'findings' }, areas.map((a) => {
    const [mark, word] = MOVES[a.movement] || MOVES.unclear;
    return el('li', {}, el('span', { class: `badge move-${a.movement}` }, el('span', { 'aria-hidden': 'true', text: mark + ' ' }), word),
      el('strong', { text: AREAS.find((x) => x.id === a.id)?.name || a.id }), el('span', { class: 'finding-text', text: a.reading }));
  })));
  if (dreams.length) kids.push(el('h3', { text: 'My dreams, beside the year' }), el('ul', { class: 'findings' }, dreams.map((d) => {
    const [mark, word] = ALIGNS[d.alignment] || ALIGNS.untouched;
    return el('li', {}, el('span', { class: `badge align-${d.alignment}` }, el('span', { 'aria-hidden': 'true', text: mark + ' ' }), word),
      el('strong', { text: data.dreams[d.number - 1]?.text || `Dream ${d.number}` }), el('span', { class: 'finding-text', text: d.evidence }));
  })));
  if (notes.length) kids.push(el('dl', { class: 'notes' }, notes.flatMap(([k, t]) => [el('dt', { text: k }), el('dd', { text: t })])));
  if (sharePicks.carry && r.carry) kids.push(el('p', { class: 'carry', text: r.carry }));
  if (sharePicks.wager && r.wager) kids.push(el('div', { class: 'wager' }, el('span', { class: 'seal', 'aria-hidden': 'true', text: String(data.year + 1) }),
    el('div', {}, el('h3', { text: `The wager for ${data.year + 1}` }), el('p', { text: r.wager }))));
  kids.push(el('p', { class: 'card-foot', text: 'A reading composed by an AI model from my own journal · themethatiwas.netlify.app' }));
  $('share-card').replaceChildren(...kids);
}
function cardText(r) {
  const { areas, dreams, notes } = cardParts(r);
  const lines = [`How my ${data.year} panned out`, `As read by ${READERS[data.reader] || 'the Timekeeper'}`, ''];
  if (sharePicks.headline) lines.push(...(r.title ? [`\u201C${r.title}\u201D`] : []), r.headline, '');
  for (const a of areas) lines.push(`${AREAS.find((x) => x.id === a.id)?.name || a.id} (${(MOVES[a.movement] || MOVES.unclear)[1].toLowerCase()}): ${a.reading}`);
  if (dreams.length) lines.push('', 'My dreams, beside the year:');
  for (const d of dreams) lines.push(`- ${data.dreams[d.number - 1]?.text || 'Dream ' + d.number} (${(ALIGNS[d.alignment] || ALIGNS.untouched)[1].toLowerCase()}): ${d.evidence}`);
  if (notes.length) lines.push('', ...notes.map(([k, t]) => `${k}: ${t}`));
  if (sharePicks.carry && r.carry) lines.push('', `To carry into next year: ${r.carry}`);
  if (sharePicks.wager && r.wager) lines.push('', `The wager for ${data.year + 1}: ${r.wager}`);
  lines.push('', 'From All the Me That I Was: themethatiwas.netlify.app');
  return lines.join('\n');
}
$('share-print').addEventListener('click', () => { play('key'); window.print(); });
$('share-copy').addEventListener('click', async () => {
  const text = cardText(data.readings[data.reader].reading);
  try { await navigator.clipboard.writeText(text); play('arrive'); $('share-note').textContent = 'Copied. Paste it into a message or an email.'; }
  catch (e) { play('refuse'); $('share-note').textContent = 'This browser would not copy it. Use Print or save as PDF.'; }
});
if (navigator.share) {
  $('share-send').hidden = false;
  $('share-send').addEventListener('click', async () => {
    play('tap');
    try { await navigator.share({ title: `How my ${data.year} panned out`, text: cardText(data.readings[data.reader].reading) }); } catch (e) { /* the person closed the sheet */ }
  });
}

// ---------- the drawer: save, load, settings, about ----------
function paintSound() {
  document.querySelectorAll('.sound-toggle').forEach((b) => {
    b.setAttribute('aria-pressed', String(soundOn()));
    b.textContent = soundOn() ? '♪ Sound on' : '♪ Sound off';
  });
}
document.querySelectorAll('.sound-toggle').forEach((b) => b.addEventListener('click', () => { setSound(!soundOn()); paintSound(); }));
paintSound();
document.querySelectorAll('.privacy-text').forEach((n) => { n.textContent = NOTICE; });
$('open-privacy').addEventListener('click', () => { play('tap'); $('privacy').showModal(); });
$('page').addEventListener('click', (e) => { if (e.target.closest('.chips label')) play('tap'); });

const drawer = $('drawer');
function paintDrawer() {
  $('drawer-sample').hidden = !data.sample;
  $('drawer-spout').textContent = spoutBanished() ? 'Spout, the over-helpful oil can, is banished. He is taking it badly.' : spoutSulking() ? 'Spout is sulking in here. He may still pop out once more. He can’t help himself.' : 'Spout, the over-helpful oil can, may pop up to offer help. He means well.';
  $('spout-toggle').setAttribute('aria-pressed', String(!spoutBanished()));
  $('spout-toggle').textContent = spoutBanished() ? 'Spout may interrupt: Off' : 'Spout may interrupt: On';
  drawer.querySelectorAll('[data-pick-reader]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pickReader === data.reader)));
}
document.querySelectorAll('.open-drawer').forEach((b) => b.addEventListener('click', () => {
  play('clunk'); paintDrawer(); drawer.showModal();
  try { history.pushState({ view: shown, drawer: true }, ''); } catch (e) { /* ignore */ }
}));
// closing the Drawer by its button also steps back, so history and screen stay in step
drawer.addEventListener('close', () => { if (history.state?.drawer) history.back(); });
window.addEventListener('popstate', (e) => {
  if (drawer.open) { drawer.close(); return; }
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  let view = e.state?.view || 'cover';
  // after a refresh the later screens have nothing in them yet, so fall back to the cover
  if (!views[view] || (view !== 'cover' && !data.reader) || ((view === 'reading' || view === 'share') && !$('reading-text').childElementCount)) view = 'cover';
  if (view === 'share' && !$('share-card').childElementCount) view = 'reading';
  show(view, true);
});
drawer.addEventListener('click', (e) => { if (e.target === drawer) drawer.close(); });
drawer.querySelectorAll('[data-pick-reader]').forEach((b) => b.addEventListener('click', () => {
  play('tick', 3);
  data.reader = b.dataset.pickReader; save(); paintDrawer(); readerLabel();
  if (!views.reading.hidden) { drawer.close(); openReading(); }
}));

$('save-file').addEventListener('click', () => {
  play('key');
  const snapshot = { app: 'All the Me That I Was', format: 1, version: VERSION, year: data.year, savedAt: new Date().toISOString(),
    reader: data.reader, areas: data.areas, dreams: data.dreams, readings: data.readings || {} };
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
  // date and time lead the name, so several saves sort in the order they were made
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())} ${two(now.getHours())}${two(now.getMinutes())}`;
  const a = el('a', { href: url, download: `${stamp} All the Me That I Was ${data.year}${data.sample ? ' (sample)' : ''}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  $('drawer-note').textContent = `Saved to a file named "${a.download}". The date and time lead the name, so later saves sort after earlier ones.`;
});
$('load-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 200000) throw new Error('too large');
    const got = JSON.parse(await file.text());
    if (got.app !== 'All the Me That I Was' || typeof got.areas !== 'object' || !Array.isArray(got.dreams)) throw new Error('not a journal');
    if ((Object.keys(own.areas).length || own.dreams.length) && !confirm('Loading this file will replace what is in the journal now. Go ahead?')) return;
    const clean = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
    const dial5 = (v) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : 0);
    own.areas = {};
    for (const a of LIFE_AREAS) {
      const s = got.areas[a.id];
      if (s) own.areas[a.id] = { jan: { dial: dial5(s.jan?.dial), line: clean(s.jan?.line, MAX_CHARS) }, year: { text: clean(s.year?.text, MAX_YEAR_CHARS) }, dec: { dial: dial5(s.dec?.dial), line: clean(s.dec?.line, MAX_CHARS) } };
    }
    own.dreams = got.dreams.slice(0, MAX_DREAMS).filter((d) => d && typeof d.text === 'string' && d.text.trim()).map((d) => ({
      kind: KINDS.some((k) => k.id === d.kind) ? d.kind : 'do', horizon: DREAM_STOPS.some((s) => s.id === d.horizon) ? d.horizon : 'someday',
      area: LIFE_AREAS.some((a) => a.id === d.area) ? d.area : null, text: d.text.slice(0, 140) }));
    own.reader = READERS[got.reader] ? got.reader : own.reader || 'timekeeper';
    own.readings = {};
    for (const who of Object.keys(READERS)) {
      const kept = got.readings?.[who];
      if (kept && typeof kept.sig === 'string' && kept.reading && typeof kept.reading.headline === 'string' && Array.isArray(kept.reading.areas) && Array.isArray(kept.reading.dreams)) own.readings[who] = kept;
    }
    data = own; save(); play('arrive');
    current = { area: 'mind', stop: 0 }; openJournal(); paintDrawer();
    const when = got.savedAt ? new Date(got.savedAt) : null;
    $('drawer-note').textContent = when && !isNaN(when) ? `Loaded your year as it was saved on ${when.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })} at ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : 'Loaded your year from the file.';
  } catch (err) {
    play('refuse');
    $('drawer-note').textContent = 'That file is not a journal saved from this app, so nothing was changed.';
  }
});
$('erase-all').addEventListener('click', () => {
  if (!confirm('Erase everything in your journal from this browser? This cannot be undone.')) return;
  play('refuse');
  own.areas = {}; own.dreams = []; own.readings = {};
  data = own; save();
  try { localStorage.removeItem(CONSENT_KEY); } catch (e) { /* ignore */ }
  drawer.close(); current = { area: 'mind', stop: 0 }; openJournal();
});
$('drawer-leave-sample').addEventListener('click', () => { drawer.close(); show('cover'); });
$('drawer-version').textContent = VERSION;
$('spout-toggle').addEventListener('click', () => {
  const banish = !spoutBanished();
  try { if (banish) localStorage.setItem(SPOUT_KEY, 'banished'); else localStorage.removeItem(SPOUT_KEY); } catch (e) { /* ignore */ }
  if (banish) { clearTimeout(spoutTimer); spout.classList.remove('in'); spout.hidden = true; play('refuse'); }
  else { nudged = false; spoutReturned = false; play('squeak'); }
  paintDrawer();
});

function celestialWeb(opts = {}) {
  const areas = opts.areas || LIFE_AREAS;
  const live = opts.links !== false;
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    return n;
  };
  const size = 380, c = size / 2, step = 26;
  const svg = s('svg', { viewBox: `0 14 ${size} ${areas.length === 4 ? 352 : areas.length === 3 ? 290 : 336}`, role: 'img', 'aria-label': 'Celestial web comparing January and December across five life areas' });
  const angle = (i) => (-90 + i * (360 / areas.length)) * Math.PI / 180;
  const pt = (i, v) => [c + Math.cos(angle(i)) * step * v, c + Math.sin(angle(i)) * step * v];
  for (let ring = 1; ring <= 5; ring++) {
    svg.append(s('polygon', { points: areas.map((_, i) => pt(i, ring).join(',')).join(' '), fill: 'none', stroke: '#7D5A38', 'stroke-width': ring === 5 ? 1.6 : 0.7, opacity: ring === 5 ? 0.9 : 0.5 }));
  }
  const openArea = (id) => { show('journal'); go(id, 0); };
  const linkTo = (id, label, ...kids) => {
    if (!live) { const plain = s('g', {}); plain.append(...kids); return plain; }
    const g = s('g', { class: 'web-link', role: 'link', tabindex: 0, 'aria-label': `Open the ${label} page` });
    g.append(s('title', {}, `Open ${label}`), ...kids);
    g.addEventListener('click', () => openArea(id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openArea(id); } });
    return g;
  };
  const links = [];
  areas.forEach((a, i) => {
    const [x, y] = pt(i, 5);
    svg.append(s('line', { x1: c, y1: c, x2: x, y2: y, stroke: '#7D5A38', 'stroke-width': 0.8, opacity: 0.6 }));
    const [lx, ly] = pt(i, 6.2);
    const [hx, hy] = pt(i, 5.75);
    links.push(linkTo(a.id, a.name,
      s('circle', { cx: hx, cy: hy, r: 30, fill: 'transparent' }),
      s('circle', { class: 'web-stud', cx: x, cy: y, r: 7.5, fill: '#C59B48', stroke: '#4f3a1c', 'stroke-width': 1.5 }),
      s('circle', { cx: x - 2, cy: y - 2, r: 2.2, fill: '#fff3c4', opacity: 0.85 }),
      s('text', { class: 'web-label', x: lx, y: ly, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 13, fill: '#3B2318', 'font-family': 'Copperplate, Palatino Linotype, Georgia, serif' }, a.short)));
  });
  const shape = (key, stroke, fill) => {
    const vals = areas.map((a) => data.areas[a.id]?.[key]?.dial || 0);
    if (vals.filter((v) => v > 0).length < 3) return;
    svg.append(s('polygon', { points: vals.map((v, i) => pt(i, v).join(',')).join(' '), fill, stroke, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }));
    vals.forEach((v, i) => { if (v) { const [x, y] = pt(i, v); svg.append(s('circle', { cx: x, cy: y, r: 4, fill: stroke, stroke: '#231712', 'stroke-width': 1 })); } });
  };
  shape('jan', '#4E7A6E', 'rgba(78,122,110,.28)');
  shape('dec', '#D98A0B', 'rgba(245,166,35,.30)');
  const hub = linkTo('dreams', 'Dreams & Horizons',
    s('circle', { cx: c, cy: c, r: 22, fill: 'transparent' }),
    s('circle', { class: 'web-stud', cx: c, cy: c, r: 13, fill: '#33544b', stroke: '#C59B48', 'stroke-width': 2.5 }),
    s('path', { d: 'M0,-10 L2.6,-2.6 L10,0 L2.6,2.6 L0,10 L-2.6,2.6 L-10,0 L-2.6,-2.6 Z', transform: `translate(${c} ${c})`, fill: '#F5A623', stroke: '#4f3a1c', 'stroke-width': 0.6 }));
  svg.append(...links, hub);
  const any = areas.filter((a) => (data.areas[a.id]?.jan?.dial || 0) > 0 || (data.areas[a.id]?.dec?.dial || 0) > 0).length;
  if (any < 3 && live) svg.append(s('text', { x: c, y: 342, 'text-anchor': 'middle', 'font-size': 12, fill: '#4a3f33', 'font-style': 'italic' }, 'Set the dials in three areas to draw the web.'));
  return svg;
}

// ---------- start ----------
console.info('All the Me That I Was: 2026', VERSION);
try { history.replaceState({ view: 'cover' }, ''); } catch (e) { /* ignore */ }
show('cover');
