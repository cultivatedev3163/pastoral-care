// Cultivate Church Hub web app. Plain JavaScript, no build step.
// All text from Planning Center is set with textContent, never as HTML.

const app = document.getElementById('app');
const state = { me: null, config: null, week: null };

// ---------- helpers ----------

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const ICONS = {
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  text: '<path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.2-4.6A8 8 0 1 1 21 12z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  heart: '<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  week: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.8.6 3 2.2 3.5 4.7"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  care: '<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  events: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 12.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/>',
  minutes: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};

function icon(name, { size = 18, fill = false, stroke = 1.6, color = 'currentColor' } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', fill ? color : 'none');
  svg.setAttribute('stroke', fill ? 'none' : color);
  svg.setAttribute('stroke-width', stroke);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name]; // constant markup only
  return svg;
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.signin) {
    state.me = null;
    renderSignIn();
    throw new Error('signin');
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

let toastTimer;
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 3500);
}

const METHOD_LABEL = { text: 'Text', call: 'Phone call', person: 'In person', email: 'Email', other: 'Note' };
const STEPS = [
  ['faith', 'Faith in Jesus', 'Talk with NAME about faith in Jesus'],
  ['baptised', 'Baptised', 'Invite NAME to the next baptism Sunday'],
  ['group', 'Small group', 'Invite NAME to a small group'],
  ['serving', 'Serving', 'Help NAME find a team to serve on'],
];

function fmtDate(iso, opts = { day: 'numeric', month: 'short' }) {
  return new Date(iso).toLocaleDateString('en-AU', opts);
}
function relDay(iso) {
  if (!iso) return 'never';
  const d = Math.floor((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return fmtDate(iso);
}
function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function weekLabel() {
  const d = new Date();
  const back = (d.getDay() + 6) % 7;
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
  return 'Week of ' + mon.toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });
}
function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
}
function telHref(p) {
  return p.phoneE164 || (p.phone || '').replace(/[^\d+]/g, '');
}

// ---------- shared pieces ----------

const STATUS_CLASS = { Engaged: 'engaged', Steady: 'steady', 'Needs Care': 'needs', Urgent: 'urgent' };
function statusChip(p) {
  if (p.status === 'Urgent') return h('span', { class: 'chip urgent' }, icon('alert', { size: 13, stroke: 2.4 }), 'Urgent');
  if (p.status) return h('span', { class: 'chip ' + (STATUS_CLASS[p.status] || '') }, p.status === 'Needs Care' ? 'Needs care' : p.status);
  if (p.isNew) return h('span', { class: 'chip' }, 'New');
  return null;
}

function stepDots(p) {
  const done = STEPS.filter(([k]) => p.steps?.[k]).length;
  return h('span', { class: 'row', style: { gap: '8px' }, role: 'img', 'aria-label': `${done} of 4 next steps` },
    h('span', { class: 'dots', 'aria-hidden': 'true' }, STEPS.map(([k]) => h('span', { class: 'dot' + (p.steps?.[k] ? ' on' : '') }))),
    h('span', { 'aria-hidden': 'true' }, `${done}/4`));
}

function ring(reached, due, { large = false } = {}) {
  const size = large ? 96 : 68;
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const pct = due ? reached / due : 1;
  const wrap = h('div', { class: 'ring' + (large ? ' lg' : ''), role: 'img', 'aria-label': `${reached} of ${due} reached` });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  const arc = document.createElementNS(ns, 'circle');
  for (const [k, v] of Object.entries({ cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#1a66a8', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': `${c * pct} ${c}` })) arc.setAttribute(k, v);
  const track = document.createElementNS(ns, 'circle');
  for (const [k, v] of Object.entries({ cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#dde5ed', 'stroke-width': 6 })) track.setAttribute(k, v);
  arc.setAttribute('stroke-width', 6);
  svg.append(track);
  if (pct > 0) svg.append(arc);
  wrap.append(svg, h('div', { class: 'inner' }, `${reached}/${due}`));
  return wrap;
}

function contactLinks(p, { email = false } = {}) {
  const out = [];
  const remember = (method) => () => sessionStorage.setItem('pending', JSON.stringify({ id: p.id, name: p.firstName, method, at: Date.now() }));
  if (p.phone) {
    out.push(h('a', { class: 'btn primary', href: `tel:${telHref(p)}`, 'aria-label': `Call ${p.firstName}`, onclick: remember('call') }, icon('phone', { stroke: 1.9 }), 'Call'));
    out.push(h('a', { class: 'btn', href: `sms:${telHref(p)}`, 'aria-label': `Text ${p.firstName}`, onclick: remember('text') }, icon('text', { stroke: 1.9 }), 'Text'));
  }
  if (p.email && email) out.push(h('a', { class: 'btn', href: `mailto:${p.email}`, 'aria-label': `Email ${p.firstName}`, onclick: remember('email') }, icon('mail', { stroke: 1.9 }), 'Email'));
  return out;
}

// After a leader taps call/text and comes back, offer to log it.
function pendingBanner() {
  let p;
  try { p = JSON.parse(sessionStorage.getItem('pending') || 'null'); } catch {}
  if (!p || Date.now() - p.at > 3 * 3600000) return null;
  const verb = { call: 'call with', text: 'text to', email: 'email to' }[p.method] || 'contact with';
  const box = h('div', { class: 'card banner', role: 'region', 'aria-label': 'Log your contact' },
    h('p', {}, `Log your ${verb} ${p.name}?`),
    h('a', { class: 'btn primary', href: `#/log/${p.id}?method=${p.method}`, onclick: () => sessionStorage.removeItem('pending') }, 'Log it'),
    h('button', { class: 'btn', type: 'button', onclick: () => { sessionStorage.removeItem('pending'); box.remove(); } }, 'Not now'));
  return box;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.me && !document.querySelector('.banner')) {
    const b = pendingBanner();
    const main = document.querySelector('main');
    if (b && main && !location.hash.startsWith('#/log')) main.prepend(b);
  }
});

// ---------- layout ----------

const CARE_PAGES = ['home', 'week', 'people', 'overview'];
function layout(active, content, { wide = false } = {}) {
  const section = active === 'home' ? 'home' : CARE_PAGES.includes(active) ? 'care' : active;
  app.dataset.section = section;
  const links = [['home', '#/', 'Home', 'home'], ['care', '#/care', 'Care', 'care'], ['tasks', '#/tasks', 'Tasks', 'tasks'], ['events', '#/events', 'Events', 'events'], ['minutes', '#/minutes', 'Minutes', 'minutes'], ['settings', '#/settings', 'Settings', 'gear']];
  const navLinks = (withIcons) => links.map(([key, href, label, ic]) => h('a', { href, 'aria-current': key === section ? 'page' : null }, icon(ic, { size: withIcons ? 22 : 19, stroke: key === section ? 2 : 1.6 }), label));
  const area = { care: ['care', 'Care'], tasks: ['tasks', 'Tasks'], events: ['events', 'Events'], minutes: ['minutes', 'Minutes'] }[section];
  if (['week', 'people', 'overview'].includes(active)) {
    const sub = [['week', '#/care', 'This week'], ['people', '#/people', 'People']];
    if (state.me?.isAdmin) sub.push(['overview', '#/overview', 'Overview']);
    content = [h('nav', { class: 'seg', 'aria-label': 'Care' }, sub.map(([k, href, label]) => h('a', { href, 'aria-current': k === active ? 'page' : null }, label))), content];
  }
  if (area) content = [h('div', { class: 'area-tag', 'aria-hidden': 'true' }, icon(area[0], { size: 15, stroke: 2.2 }), area[1]), content];
  const main = h('main', { class: wide ? 'wide' : '', id: 'main' }, content);
  app.replaceChildren(h('div', { class: 'shell' },
    h('aside', { class: 'side' },
      h('a', { class: 'brand', href: '#/', 'aria-label': 'Cultivate Church Hub home' }, h('img', { src: '/cultivate-mark.png', alt: '' }), h('div', {}, h('div', { class: 'eyebrow' }, 'Cultivate Church'), h('strong', {}, 'Church ', h('em', {}, 'Hub')))),
      h('nav', { 'aria-label': 'Main' }, navLinks()),
      h('div', { class: 'who' }, h('div', { class: 'muted' }, 'Signed in as'), h('div', { style: { fontWeight: 600, marginTop: '2px' } }, state.me?.name || ''))),
    main,
    h('nav', { class: 'tabbar', 'aria-label': 'Main' }, navLinks(true))));
  window.scrollTo(0, 0);
  return main;
}

function loading(active, text) {
  layout(active, h('div', { class: 'loading' }, text || (CARE_PAGES.includes(active) ? 'Loading from Planning Center…' : 'Loading…')));
}

function errorView(active, err) {
  if (err.message === 'signin') return;
  layout(active, h('div', { class: 'empty' }, h('p', {}, err.message), h('button', { class: 'btn', onclick: route }, 'Try again')));
}

// ---------- screens ----------

function renderSignIn() {
  const params = new URLSearchParams(location.search);
  app.replaceChildren(h('div', { class: 'signin' },
    h('div', { class: 'hero' },
      h('img', { src: '/cultivate-mark.png', alt: 'Cultivate Church' }),
      h('div', { class: 'eyebrow', style: { marginTop: '40px' } }, 'Pastoral care'),
      h('h1', {}, 'Cultivate Church ', h('em', {}, 'Hub')),
      h('p', { class: 'muted', style: { maxWidth: '290px', lineHeight: '23px', margin: '16px 0 0' } }, 'Sign in with your Planning Center account to see the people in your care this week.'),
      params.get('error') ? h('p', { role: 'alert', style: { color: 'var(--accent)' } }, "Sign-in didn't finish. Please try again.") : null),
    h('div', { class: 'foot' },
      h('a', { class: 'btn primary big', href: '/auth/login', onclick: (e) => {
        const pair = crypto.getRandomValues(new Uint8Array(16)).reduce((t, b) => t + b.toString(16).padStart(2, '0'), '');
        localStorage.setItem('pair', pair);
        e.currentTarget.href = '/auth/login?pair=' + pair;
      } }, 'Sign in with Planning Center'),
      h('div', { class: 'well row', style: { alignItems: 'flex-start', gap: '12px' } }, icon('lock', { size: 20 }), h('div', { class: 'small muted' }, 'Names, statuses and notes stay in Planning Center. This app only shows and updates them.')),
      h('div', { class: 'small muted', style: { textAlign: 'center' } }, 'No Planning Center login? Ask Daniel.'))));
}

function sinceText(p) {
  if (!p.lastContact) return 'Not contacted yet';
  const d = p.daysSinceContact;
  if (d === 0) return `${METHOD_LABEL[p.lastContact.method]} today`;
  if (d === 1) return `${METHOD_LABEL[p.lastContact.method]} yesterday`;
  if (d < 14) return `${d} days since last contact`;
  return `${Math.floor(d / 7)} weeks since last contact`;
}

function personCard(p, { showLeader = false, quiet = false } = {}) {
  const logBtn = h('a', { class: 'btn' + (p.phone || quiet ? '' : ' primary'), href: `#/log/${p.id}` }, 'Log contact');
  return h('li', { class: 'card' + (p.reached ? ' reached' : '') },
    h('div', { class: 'person-top' },
      h('a', { class: 'person-name', href: `#/p/${p.id}` }, p.name),
      p.reached ? h('span', { class: 'chip done' }, icon('check', { size: 13, stroke: 2.6 }), 'Reached') : statusChip(p)),
    h('div', { class: 'meta' },
      h('span', {}, sinceText(p), showLeader && p.leader ? ` · ${p.leader}` : ''),
      stepDots(p)),
    p.reached || quiet ? null : h('div', { class: 'row actions' }, contactLinks(p), logBtn));
}

async function renderWeek() {
  loading('week');
  try {
    const week = await api('/week');
    state.week = week;
    const { summary, people, thanks } = week;
    if (week.notLeader) {
      return layout('week', [h('div', { class: 'eyebrow' }, weekLabel()), h('h1', { style: { fontSize: '34px', marginTop: '6px' } }, 'Welcome'),
        h('p', { class: 'muted' }, state.me.isAdmin ? 'You are not set as a care leader yourself. See the Overview for everyone.' : 'You are not set up as a care leader yet. Ask Daniel to add you.')]);
    }
    const due = people.filter((p) => p.due).sort((a, b) => a.reached - b.reached || rank(a) - rank(b));
    const notDue = people.filter((p) => !p.due);
    const sub = summary.due === 0 ? 'Nobody is due this week.' : summary.toGo === 0 ? 'Everyone reached this week. Thank you!' : `${summary.toGo} still to reach this week`;
    const main = layout('week', [
      h('div', { class: 'eyebrow' }, weekLabel()),
      h('div', { class: 'page-head' }, h('h1', {}, 'This week')),
      summary.due ? h('div', { class: 'card progress', role: 'img', 'aria-label': `${summary.reached} of ${summary.due} reached` },
        h('div', { class: 'top' }, h('span', {}, `${summary.reached} of ${summary.due} reached`), h('span', {}, summary.toGo ? `${summary.toGo} to go` : 'All done')),
        h('div', { class: 'bar' }, h('div', { style: { width: `${Math.round((summary.reached / summary.due) * 100)}%` } })))
        : h('div', { class: 'muted', style: { fontSize: '14px', marginTop: '6px' } }, sub),
      pendingBanner(),
      due.length ? h('ul', { class: 'list' }, due.map((p) => personCard(p))) : h('div', { class: 'empty' }, 'Nobody is due this week.'),
      thanks.length ? h('div', { class: 'card row', style: { marginTop: '16px', justifyContent: 'space-between' } },
        h('span', { class: 'row small', style: { gap: '8px' } }, icon('heart', { size: 16, fill: true, color: '#1a66a8' }),
          `${state.me.adminName} thanked you for your ${thanksPhrase(thanks[0])} ${thanks[0].personName}`),
        thanks.length > 1 ? h('span', { class: 'small muted' }, `+${thanks.length - 1} more`) : null) : null,
      notDue.length ? [h('div', { class: 'section-title' }, h('h2', {}, 'Not due yet'), h('span', { class: 'small muted' }, `${notDue.length}`)),
        h('ul', { class: 'list' }, notDue.map((p) => personCard({ ...p, reached: false }, { quiet: true })))] : null,
    ]);
    return main;
  } catch (e) { errorView('week', e); }
}

function rank(p) {
  return { Urgent: 0, 'Needs Care': 1 }[p.status] ?? (p.isNew ? 2 : 3);
}
function thanksPhrase(t) {
  return { call: 'call with', text: 'text to', person: 'visit with', email: 'email to' }[t.method] || 'care for';
}

async function renderPeople(all = false) {
  loading('people');
  try {
    const { people } = await api('/people' + (all ? '?all=1' : ''));
    let query = '';
    const listEl = h('ul', { class: 'list' });
    const draw = () => {
      const q = query.toLowerCase();
      const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q));
      listEl.replaceChildren(...(shown.length ? shown.map((p) => personCard({ ...p, reached: false }, { showLeader: all, quiet: !p.due })) : [h('li', { class: 'empty' }, 'No one found.')]));
    };
    draw();
    layout('people', [
      h('div', { class: 'eyebrow' }, all ? 'Everyone in care' : 'In your care'),
      h('div', { class: 'page-head' }, h('h1', {}, all ? 'Everyone' : 'Your people'), h('span', { class: 'muted' }, String(people.length))),
      state.me.isAdmin ? h('div', { class: 'row', style: { marginTop: '16px' } },
        h('a', { class: 'btn', href: '#/people', 'aria-pressed': String(!all) }, 'Mine'),
        h('a', { class: 'btn', href: '#/people/all', 'aria-pressed': String(all) }, 'Everyone')) : null,
      h('label', { class: 'field' }, h('span', { class: 'visually-hidden' }, 'Search'),
        h('input', { type: 'search', placeholder: 'Search by name', oninput: (e) => { query = e.target.value; draw(); } })),
      listEl,
    ]);
  } catch (e) { errorView('people', e); }
}

async function renderProfile(id) {
  loading('people');
  try {
    const p = await api(`/person/${id}`);
    const done = STEPS.filter(([k]) => p.steps[k]).length;
    const next = STEPS.find(([k]) => !p.steps[k]);
    const stepsEl = h('div', { class: 'tiles' }, STEPS.map(([k, label]) => {
      const inner = [h('span', { class: 'mark' }, p.steps[k] ? icon('check', { size: 16, stroke: 2.8, color: '#fff' }) : null), h('span', {}, label), h('span', { class: 'state' }, p.steps[k] ? 'Done' : 'Not yet')];
      if (!p.canEdit) return h('div', { class: 'tile' + (p.steps[k] ? ' on' : ''), role: 'img', 'aria-label': `${label}: ${p.steps[k] ? 'done' : 'not yet'}` }, inner);
      return h('button', { class: 'tile' + (p.steps[k] ? ' on' : ''), type: 'button', 'aria-pressed': String(p.steps[k]), 'aria-label': `${label}: ${p.steps[k] ? 'done' : 'not yet'}. Tap to change.`, onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try { await api(`/person/${id}/step`, { method: 'POST', body: { key: k, done: !p.steps[k] } }); renderProfile(id); } catch (err) { toast(err.message); btn.disabled = false; }
      } }, inner);
    }));

    const statusEl = p.canEdit
      ? h('div', {}, h('div', { class: 'field-label', style: { marginTop: '18px' } }, 'Care status'),
          h('div', { class: 'status-picker' }, ['Engaged', 'Steady', 'Needs Care', 'Urgent'].map((s) => h('button', { class: 'btn s-' + STATUS_CLASS[s], type: 'button', 'aria-pressed': String(p.status === s), onclick: async () => {
            try { await api(`/person/${id}/status`, { method: 'POST', body: { status: p.status === s ? null : s } }); renderProfile(id); } catch (err) { toast(err.message); }
          } }, s === 'Needs Care' ? 'Needs care' : s))))
      : null;

    const flagEl = h('div', { class: 'toggle-row' },
      h('div', {}, h('div', { style: { fontWeight: 600 } }, p.canEdit ? 'Flagged for review' : `Flag for ${state.me.adminName}`),
        h('div', { class: 'small muted' }, p.canEdit ? (p.flagged ? 'A leader asked you to look at this person.' : 'No flag raised.') : `Ask ${state.me.adminName} to review ${p.firstName}’s care status`)),
      h('button', { class: 'switch', role: 'switch', 'aria-checked': String(p.flagged), 'aria-label': 'Flag for review', disabled: !p.canEdit && p.flagged ? true : null, onclick: async () => {
        try { await api(`/person/${id}/flag`, { method: 'POST', body: { flagged: !p.flagged } }); toast(p.flagged ? 'Flag cleared' : `${state.me.adminName} will take a look`); renderProfile(id); } catch (err) { toast(err.message); }
      } }));

    const history = p.contacts.length
      ? h('ul', { class: 'history' }, p.contacts.map((c) => h('li', {},
          h('div', { style: { fontWeight: 600, fontSize: '14px' } }, `${METHOD_LABEL[c.method]}${c.noAnswer ? ' (no answer)' : ''} · ${fmtDate(c.date)}`, h('span', { class: 'muted', style: { fontWeight: 400 } }, c.byName ? ` · ${c.byName}` : '')),
          c.note ? h('p', { class: 'muted', style: { margin: '3px 0 0', fontSize: '14px', lineHeight: '20px', whiteSpace: 'pre-wrap' } }, c.note) : null)))
      : h('p', { class: 'muted small' }, 'No contact logged yet.');

    layout('people', [
      h('a', { href: 'javascript:history.back()', class: 'btn icon plain', 'aria-label': 'Back' }, icon('back')),
      h('div', { class: 'row', style: { gap: '16px', marginTop: '18px' } },
        h('div', { class: 'avatar' }, p.avatar ? h('img', { src: p.avatar, alt: '' }) : initials(p.name)),
        h('div', { style: { minWidth: 0 } }, h('h1', { style: { fontSize: '28px' } }, p.name),
          h('div', { class: 'small muted', style: { marginTop: '4px' } }, `Leader: ${p.leaderName} · every ${state.config.contactDays / 7} weeks`),
          h('div', { style: { marginTop: '8px' } }, statusChip(p)))),
      h('div', { class: 'row actions', style: { marginTop: '18px' } }, contactLinks(p, { email: true }), h('a', { class: 'btn', href: `#/log/${id}` }, 'Log')),
      h('div', { class: 'cols', style: { marginTop: '22px' } },
        h('div', {},
          h('section', { class: 'card' },
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'card-label' }, `Next steps · ${done} of 4`), h('span', { class: 'small muted' }, p.canEdit ? 'Tap to change' : `Set by ${state.me.adminName}`)),
            stepsEl,
            h('p', { class: 'small muted', style: { margin: '14px 0 0' } }, next ? `Next: ${next[2].replace('NAME', p.firstName)}.` : `All four steps are happening. Celebrate with ${p.firstName}!`)),
          h('section', { class: 'card', style: { marginTop: '18px' } }, statusEl, flagEl)),
        h('section', { class: 'card', style: { marginTop: '18px' } },
          h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'card-label' }, 'Care history'), h('a', { class: 'btn', style: { height: '36px' }, href: `#/log/${id}` }, '+ Log')),
          history)),
    ], { wide: true });
  } catch (e) { errorView('people', e); }
}

async function renderLog(id, preset) {
  loading('week');
  try {
    const p = await api(`/person/${id}`);
    let method = preset || 'call';
    let noAnswer = false;
    let flag = false;
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const methods = h('div', { class: 'methods', role: 'radiogroup', 'aria-label': 'How did you connect?' });
    const drawMethods = () => methods.replaceChildren(...Object.entries({ text: 'Text', call: 'Phone call', person: 'In person', email: 'Email' }).map(([k, label]) =>
      h('button', { class: 'btn', type: 'button', role: 'radio', 'aria-checked': String(method === k), 'aria-pressed': String(method === k), onclick: () => { method = k; drawMethods(); } }, label)));
    drawMethods();
    const noAnswerBtn = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': 'false', 'aria-label': 'Tried, but no answer', onclick: () => { noAnswer = !noAnswer; noAnswerBtn.setAttribute('aria-checked', String(noAnswer)); } });
    const flagBtn = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(p.flagged), 'aria-label': `Flag for ${state.me.adminName}`, disabled: p.flagged ? true : null, onclick: () => { flag = !flag; flagBtn.setAttribute('aria-checked', String(flag)); } });
    const dateIn = h('input', { type: 'date', value: todayStr, max: todayStr, id: 'when' });
    const noteIn = h('textarea', { id: 'note', placeholder: `How is ${p.firstName}? Anything to pray for or follow up?` });
    const save = h('button', { class: 'btn primary big', type: 'submit' }, 'Save contact');

    layout('week', h('form', { onsubmit: async (e) => {
      e.preventDefault();
      save.disabled = true;
      save.textContent = 'Saving…';
      try {
        const [y, m, d] = dateIn.value.split('-').map(Number);
        const when = dateIn.value === todayStr ? new Date() : new Date(y, m - 1, d, 12);
        await api(`/person/${id}/contact`, { method: 'POST', body: { method, noAnswer, note: noteIn.value, date: when.toISOString(), flag } });
        sessionStorage.removeItem('pending');
        location.hash = `#/saved/${id}?method=${method}&d=${dateIn.value}&name=${encodeURIComponent(p.firstName)}${noAnswer ? '&na=1' : ''}`;
      } catch (err) {
        toast(err.message);
        save.disabled = false;
        save.textContent = 'Save contact';
      }
    } },
      h('div', { class: 'row', style: { gap: '14px' } }, h('a', { href: 'javascript:history.back()', class: 'btn icon plain', 'aria-label': 'Back' }, icon('back')), h('div', { class: 'eyebrow' }, 'Log a contact')),
      h('h1', { style: { fontSize: '30px', marginTop: '18px' } }, p.name),
      h('div', { class: 'field-label', style: { marginTop: '22px' } }, 'How did you connect?'),
      methods,
      h('div', { class: 'toggle-row' }, h('div', { style: { fontWeight: 600, fontSize: '14px' } }, 'Tried, but no answer'), noAnswerBtn),
      h('label', { class: 'field', for: 'when' }, h('span', {}, 'When'), dateIn),
      h('label', { class: 'field', for: 'note' }, h('span', {}, `Note · only you and ${state.me.adminName} see it`), noteIn),
      h('div', { class: 'card toggle-row', style: { marginTop: '20px' } },
        h('div', {}, h('div', { style: { fontWeight: 600 } }, `Flag for ${state.me.adminName}`), h('div', { class: 'small muted' }, p.flagged ? 'Already flagged' : `Ask ${state.me.adminName} to review ${p.firstName}’s care status`)),
        flagBtn),
      h('div', { style: { marginTop: '24px' } }, save)));
  } catch (e) { errorView('week', e); }
}

const ENCOURAGE = [
  (n) => [`${n} knows they’ve been `, h('em', {}, 'thought of'), '.'],
  (n) => [`That matters to `, h('em', {}, n), '.'],
  (n) => [`Another step of `, h('em', {}, 'care'), ` for ${n}.`],
];

function savedDate(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
}

async function renderSaved(id, params) {
  const name = params.get('name') || 'They';
  const method = params.get('method');
  let week;
  try { week = await api('/week'); } catch (e) { if (e.message === 'signin') return; week = null; }
  const s = week?.summary || { reached: 0, due: 0, toGo: 0 };
  if (week && s.due > 0 && s.toGo === 0) return renderAllDone(week);
  const next = week?.people.filter((p) => p.due && !p.reached).sort((a, b) => rank(a) - rank(b))[0];
  const line = params.get('na') ? [`Thanks for trying. We’ll keep ${name} on your list.`] : ENCOURAGE[Math.floor(Math.random() * ENCOURAGE.length)](name);
  layout('week', h('div', { class: 'celebrate' },
    h('div', { class: 'bloom' }, h('div', { class: 'tick' }, icon('check', { size: 36, stroke: 2.6, color: '#fff' }))),
    h('div', { class: 'eyebrow', style: { marginTop: '22px' } }, 'Contact logged'),
    h('h1', { style: { fontSize: '30px', maxWidth: '320px' } }, line),
    h('p', { class: 'muted small' }, `${METHOD_LABEL[method] || ''} · ${savedDate(params.get('d')).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}`),
    s.due ? h('div', { class: 'card row', style: { marginTop: '18px', textAlign: 'left', width: '100%', maxWidth: '420px', gap: '16px' } },
      ring(s.reached, s.due, { large: true }),
      h('div', {}, h('div', { style: { fontWeight: 600 } }, s.reached * 2 >= s.due ? 'Halfway there' : 'Good start'), h('div', { class: 'small muted' }, `${s.reached} of your ${s.due} people reached this week. ${s.toGo} to go.`))) : null,
    next ? h('div', { class: 'card', style: { marginTop: '14px', width: '100%', maxWidth: '420px', textAlign: 'left' } },
      h('div', { class: 'eyebrow' }, 'Next up'),
      h('div', { class: 'row', style: { justifyContent: 'space-between', marginTop: '8px' } }, h('span', { class: 'person-name' }, next.name), h('a', { class: 'btn primary', href: `#/log/${next.id}` }, 'Log contact'))) : null,
    h('a', { class: 'btn', href: '#/care', style: { marginTop: '14px' } }, 'Back to this week')));
}

function renderAllDone(week) {
  const thanks = week.thanks || [];
  layout('week', h('div', { class: 'celebrate' },
    h('div', { class: 'bloom' }, h('div', { class: 'tick' }, icon('check', { size: 36, stroke: 2.6, color: '#fff' }))),
    h('div', { class: 'eyebrow', style: { marginTop: '22px' } }, weekLabel()),
    h('h1', { style: { fontSize: '40px' } }, 'Everyone ', h('em', {}, 'reached')),
    h('p', { class: 'muted', style: { maxWidth: '320px' } }, `All ${week.summary.due} of your people heard from you this week. Thank you, ${state.me.firstName}.`),
    thanks.length ? h('div', { class: 'card', style: { width: '100%', maxWidth: '420px', textAlign: 'left', marginTop: '12px' } },
      h('div', { class: 'eyebrow' }, `From ${state.me.adminName}`),
      thanks.slice(0, 3).map((t) => h('div', { class: 'activity' }, icon('heart', { size: 18, fill: true, color: '#1a66a8' }),
        h('div', {}, h('div', { style: { fontSize: '14px' } }, `${state.me.adminName} thanked you for your ${thanksPhrase(t)} ${t.personName}`), h('div', { class: 'small muted' }, relDay(t.at)))))) : null,
    h('a', { class: 'btn', href: '#/care', style: { marginTop: '14px' } }, 'Back to this week')));
}

async function renderOverview() {
  loading('overview');
  try {
    const o = await api('/overview');
    const t = o.totals;
    const methodsText = (m) => Object.entries(m).map(([k, n]) => `${n} ${METHOD_LABEL[k].toLowerCase()}`).join(' · ') || '—';
    const heart = (r) => {
      const b = h('button', { class: 'heart', type: 'button', 'aria-pressed': String(!!r.thanked), 'aria-label': `Thank ${r.byName || 'leader'} for contacting ${r.personName}`, onclick: async () => {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on));
        try { await api('/thanks', { method: 'POST', body: { noteId: r.id, leaderPersonId: r.byPersonId, on } }); if (on) toast(`${r.byName || 'They'} will see your thanks`); } catch (err) { b.setAttribute('aria-pressed', String(!on)); toast(err.message); }
      } }, icon('heart', { size: 18, fill: true }));
      return b;
    };
    layout('overview', [
      h('div', { class: 'eyebrow' }, `Pastor · ${weekLabel().toLowerCase()}`),
      h('div', { class: 'page-head' }, h('h1', {}, 'How we’re caring')),
      h('div', { class: 'stats' },
        h('div', { class: 'card stat' }, h('b', {}, `${t.reached}`), h('span', {}, `of ${t.due} due reached`)),
        h('div', { class: 'card stat needs' }, h('b', {}, `${t.needsCare}`), h('span', {}, 'need care')),
        h('div', { class: 'card stat urgent' }, h('b', {}, `${t.urgent}`), h('span', {}, 'urgent'))),
      h('div', { class: 'cols', style: { marginTop: '8px' } },
        h('div', {},
          h('div', { class: 'section-title' }, h('h2', {}, `Leaders · ${o.leaders.length}`), h('span', { class: 'small muted' }, `${t.people} people in care`)),
          h('div', { class: 'card table-box' }, h('table', { class: 'leaders' },
            h('thead', {}, h('tr', {}, ['Leader', 'This week', 'Methods', 'Last logged', 'Needs care'].map((c) => h('th', { scope: 'col' }, c)))),
            h('tbody', {}, o.leaders.map((l) => h('tr', {},
              h('th', { scope: 'row' }, l.option + (l.isAdmin ? ' (you)' : '')),
              h('td', {}, `${l.reached}/${l.due}`, l.due && l.reached / l.due < 0.34 && l.lastLogged && (Date.now() - new Date(l.lastLogged)) > 10 * 86400000 ? h('span', { class: 'muted' }, ' · behind') : ''),
              h('td', { class: 'muted' }, methodsText(l.methods)),
              h('td', { class: 'muted' }, l.lastLogged ? relDay(l.lastLogged) : 'never'),
              h('td', {}, String(l.needsCare)))))))),
        h('div', {},
          h('div', { class: 'section-title' }, h('h2', {}, 'Needs your attention')),
          o.attention.length ? h('ul', { class: 'list' }, o.attention.map((a) => h('li', { class: 'card person-top' },
            h('div', {}, h('a', { class: 'person-name', href: `#/p/${a.id}`, style: { fontSize: '17px' } }, a.name), h('div', { class: 'small muted' }, `${a.reason} · ${a.leader}`)),
            a.flagged && a.status !== 'Urgent' ? h('span', { class: 'chip flag' }, icon('flag', { size: 13 }), 'Flagged') : statusChip(a)))) : h('div', { class: 'card empty' }, 'Nobody needs extra attention right now.'),
          h('div', { class: 'section-title' }, h('h2', {}, 'Latest activity'), h('span', { class: 'small muted' }, 'tap the heart to say thanks')),
          h('div', { class: 'card' }, o.recent.length ? o.recent.map((r) => h('div', { class: 'activity' },
            h('div', { style: { flex: 1, minWidth: 0 } },
              h('div', { style: { fontSize: '14px' } }, h('strong', {}, r.byPersonId === state.me.personId ? 'You' : (r.byName || 'Someone')), ' · ', h('a', { href: `#/p/${r.personId}` }, r.personName), ` · ${METHOD_LABEL[r.method].toLowerCase()}${r.noAnswer ? ' (no answer)' : ''}`),
              h('div', { class: 'small muted' }, relDay(r.date))),
            r.byPersonId && r.byPersonId !== state.me.personId ? heart(r) : null)) : h('p', { class: 'muted small' }, 'No contacts logged in the last two weeks.')))),
    ], { wide: true });
  } catch (e) { errorView('overview', e); }
}

async function renderSettings() {
  const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && state.me.vapidPublic;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let subscribed = false;
  if (pushSupported) {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 3000))]);
    subscribed = !!(reg && (await reg.pushManager.getSubscription()));
  }
  const pushBtn = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(subscribed), 'aria-label': 'Notifications on this device', onclick: async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (subscribed) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) { await api('/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
        subscribed = false;
      } else {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return toast('Notifications are blocked in your settings.');
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(state.me.vapidPublic) });
        await api('/push/subscribe', { method: 'POST', body: sub.toJSON() });
        subscribed = true;
        toast('Reminders are on for this device');
      }
      pushBtn.setAttribute('aria-checked', String(subscribed));
    } catch (err) { toast(err.message); }
  } });

  layout('settings', [
    h('div', { class: 'eyebrow' }, state.me.name),
    h('h1', { style: { fontSize: '32px', marginTop: '4px' } }, 'Settings'),
    h('section', { class: 'card', style: { marginTop: '20px' } },
      h('h2', { style: { fontSize: '20px' } }, 'Reminders'),
      h('p', { class: 'small muted' }, 'Mondays at 5pm: who to reach that week. Tuesdays at 9am: your tasks due that week. Both come by email, and as notifications on this device if you turn them on. Nudges and date changes come as notifications too.'),
      pushSupported ? h('div', { class: 'toggle-row' }, h('div', { style: { fontWeight: 600 } }, 'Notifications on this device'), pushBtn)
        : h('p', { class: 'small' }, isIOS && !standalone ? 'On iPhone, first add this app to your Home Screen: tap Share, then “Add to Home Screen”. Then open it from there and come back here.' : 'This browser can’t show notifications. The Monday email still comes.')),
    !standalone ? h('section', { class: 'card', style: { marginTop: '18px' } },
      h('h2', { style: { fontSize: '20px' } }, 'Add to your Home Screen'),
      h('p', { class: 'small muted' }, isIOS ? 'In Safari, tap the Share button, then “Add to Home Screen”. It opens like an app.' : 'In Chrome, open the menu and choose “Install app” or “Add to Home screen”.')) : null,
    state.me.isAdmin ? h('section', { class: 'card', style: { marginTop: '18px' } },
      h('h2', { style: { fontSize: '20px' } }, 'Weekly reminder (pastor only)'),
      h('p', { class: 'small muted' }, 'Preview who each leader will be told about on Monday, or send the reminder to just yourself.'),
      h('div', { class: 'row', style: { flexWrap: 'wrap' } },
        h('button', { class: 'btn', onclick: async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          try {
            const r = await api('/admin/weekly', { method: 'POST', body: { send: false } });
            const out = document.getElementById('weekly-out');
            out.replaceChildren(...(r.error ? [h('p', {}, r.error)] : (r.sent || []).map((s) => h('div', { class: 'small' }, `${s.leader}: ${s.due} to reach${s.email ? ' · email ready' : ' · no email (check email setup)'}`))));
          } catch (err) { toast(err.message); }
          btn.disabled = false;
        } }, 'Preview Monday reminder'),
        h('button', { class: 'btn', onclick: async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          try {
            const r = await api('/admin/test-reminder', { method: 'POST', body: {} });
            document.getElementById('weekly-out').replaceChildren(h('div', { class: 'small' }, `Email: ${r.email}`), h('div', { class: 'small' }, `Notifications sent to ${r.push} of your devices.`));
          } catch (err) { toast(err.message); }
          btn.disabled = false;
        } }, 'Send me a test')),
      h('div', { id: 'weekly-out', style: { marginTop: '12px' } })) : null,
    state.me.isAdmin ? h('section', { class: 'card', style: { marginTop: '18px' } },
      h('h2', { style: { fontSize: '20px' } }, 'Tuesday task reminder (pastor only)'),
      h('p', { class: 'small muted' }, 'See what each leader will be told about on Tuesday morning.'),
      h('button', { class: 'btn', onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const r = await api('/admin/task-reminder', { method: 'POST', body: { send: false } });
          const out = document.getElementById('tasks-out');
          const rows = r.sent || [];
          out.replaceChildren(...(r.skipped ? [h('p', { class: 'small' }, 'Tasks are still being set up.')] : rows.length ? rows.map((s) => h('div', { class: 'small' }, `${s.leader}: ${s.tasks} due this week${s.overdue ? `, ${s.overdue} overdue` : ''}`)) : [h('p', { class: 'small' }, 'Nobody has tasks due in the next week.')]));
        } catch (err) { toast(err.message); }
        btn.disabled = false;
      } }, 'Preview Tuesday reminder'),
      h('div', { id: 'tasks-out', style: { marginTop: '12px' } })) : null,
    state.me.isAdmin ? h('section', { class: 'card', style: { marginTop: '18px' } },
      h('h2', { style: { fontSize: '20px' } }, 'Meeting minutes (pastor only)'),
      h('p', { class: 'small muted' }, 'Circleback sends each finished meeting to the hub. To connect it, in Circleback go to Automations, add a webhook step, and paste this address:'),
      h('div', { class: 'well', style: { wordBreak: 'break-all', fontSize: '14px', fontWeight: 600 } }, `${location.origin}/api/hooks/circleback`),
      h('p', { class: 'small muted' }, 'Circleback then shows a signing secret. Save it in GitHub as a repository secret named CIRCLEBACK_SECRET, the same way as the other secrets. Please don’t paste it into a chat.')) : null,
    h('section', { class: 'card', style: { marginTop: '18px' } },
      h('div', { class: 'small muted' }, 'Signed in as'), h('div', { style: { fontWeight: 600, margin: '2px 0 14px' } }, state.me.name),
      h('button', { class: 'btn', onclick: async () => { await api('/logout', { method: 'POST', body: {} }); state.me = null; renderSignIn(); } }, 'Sign out')),
  ]);
}

function b64ToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---------- hub: home, tasks, events, minutes ----------

const TASK_STATUS = {
  todo: { label: 'Haven’t started', cls: 'todo' },
  doing: { label: 'In progress', cls: 'doing' },
  done: { label: 'Complete', cls: 'done' },
};

function ymdToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date());
}
function ymdAdd(ymd, n) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function fmtYmd(ymd, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!ymd) return '';
  return new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { ...opts, timeZone: 'UTC' });
}
function fmtTime(hhmm) {
  if (!hhmm) return '';
  const [hh, mm] = hhmm.split(':').map(Number);
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')}${hh < 12 ? 'am' : 'pm'}`;
}
function daysUntil(ymd) {
  return Math.round((new Date(ymd + 'T00:00:00Z') - new Date(ymdToday() + 'T00:00:00Z')) / 86400000);
}
function whenText(ymd) {
  const n = daysUntil(ymd);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n > 1 && n < 7) return `in ${n} days`;
  return fmtYmd(ymd);
}
function plural(n, one, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`;
}

function statusPill(t) {
  if (t.overdue) return h('span', { class: 'pill overdue' }, h('span', { class: 'lamp' }), 'Overdue');
  const s = TASK_STATUS[t.status] || TASK_STATUS.todo;
  return h('span', { class: 'pill ' + s.cls }, h('span', { class: 'lamp' }), s.label);
}
function eventTag(t) {
  if (!t.eventId) return null;
  return h('a', { class: 'evtag', href: `#/events/${t.eventId}` }, icon('events', { size: 14, stroke: 1.9 }), t.eventTitle || 'Event');
}
function personBadge(name, { size = 'sm' } = {}) {
  return h('span', { class: 'badge ' + size, 'aria-hidden': 'true' }, initials(name || '?').slice(0, 1));
}
function dueLine(t) {
  if (!t.due) return h('span', { class: 'due' }, icon('clock', { size: 15 }), 'No due date');
  if (t.overdue) return h('span', { class: 'due late' }, icon('clock', { size: 15, stroke: 2 }), `Overdue · was ${fmtYmd(t.due)}`);
  if (t.status === 'done') return h('span', { class: 'due' }, icon('check', { size: 15 }), t.completedAt ? `Done ${relDay(t.completedAt)}` : 'Done');
  return h('span', { class: 'due' }, icon('clock', { size: 15 }), `Due ${fmtYmd(t.due)}`);
}
function backLink(href, label) {
  return h('a', { class: 'back', href }, icon('back', { size: 18, stroke: 2 }), label);
}
function hubError(active, e) {
  if (e.message === 'signin') return;
  errorView(active, e);
}

// ----- Home -----

async function renderHome() {
  loading('home');
  const [week, hub] = await Promise.all([api('/week').catch((e) => ({ error: e })), api('/hub/summary').catch((e) => ({ error: e }))]);
  if (week.error?.message === 'signin' || hub.error?.message === 'signin') return;
  const today = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
  const careN = week.error || week.notLeader ? null : week.summary.toGo;
  const careSub = week.error ? 'Couldn’t load this week' : week.notLeader ? 'See everyone’s care' : week.summary.due === 0 ? 'Nobody due this week' : careN === 0 ? 'Everyone reached. Thank you!' : 'Pastoral care this week';
  let taskSub = 'Being set up';
  let taskN = null;
  let eventSub = 'Being set up';
  let eventN = null;
  if (!hub.error) {
    const t = hub.tasks;
    taskN = t.open;
    const bits = [];
    if (t.dueToday) bits.push(`${t.dueToday} due today`);
    if (t.dueTomorrow) bits.push(`${t.dueTomorrow} due tomorrow`);
    if (t.overdue) bits.push(`${t.overdue} overdue`);
    taskSub = bits.length ? bits.join(', ') : t.open ? 'Nothing due in the next day' : 'All caught up';
    eventN = hub.events.upcoming;
    eventSub = hub.events.next ? `${hub.events.next.title} ${whenText(hub.events.next.date)}` : 'Nothing coming up';
  }
  const card = (cls, href, ic, title, sub, n, unit) =>
    h('a', { class: 'home-card ' + cls, href },
      h('span', { class: 'home-icon' }, icon(ic, { size: 28, stroke: 1.9, color: '#fff' })),
      h('span', { class: 'home-text' }, h('span', { class: 'home-title' }, title), h('span', { class: 'home-sub' }, sub)),
      n === null ? null : h('span', { class: 'home-count' }, h('b', {}, String(n)), h('span', {}, unit)));
  layout('home', [
    h('div', { class: 'muted', style: { fontSize: '14px' } }, today),
    h('h1', { class: 'hello' }, `Hi ${state.me.firstName || state.me.name}`),
    h('div', { class: 'muted', style: { fontSize: '15px', marginTop: '6px' } }, 'Here’s what needs you today.'),
    state.me.isAdmin && hub.approvals ? h('a', { class: 'card banner', href: '#/tasks/team', style: { textDecoration: 'none' } },
      h('p', {}, `${plural(hub.approvals, 'date change')} waiting for you`), h('span', { class: 'btn primary' }, 'Review')) : null,
    pendingBanner(),
    h('div', { class: 'home-cards' },
      card('care', week.notLeader && state.me.isAdmin ? '#/overview' : '#/care', 'care', 'Care', careSub, careN, 'to contact'),
      card('tasks', '#/tasks', 'tasks', 'Tasks', taskSub, taskN, 'open'),
      card('events', '#/events', 'events', 'Events', eventSub, eventN, 'coming up')),
  ]);
}

// ----- Tasks -----

function taskRow(t, { showPeople = false } = {}) {
  const others = t.assignees.filter((a) => a.personId !== state.me.personId);
  return h('li', { class: 'task-row' },
    h('a', { class: 'task-title', href: `#/tasks/${t.id}` }, t.title),
    t.shared && others.length && !showPeople ? h('span', { class: 'with' }, personBadge(others[0].name), `Shared with ${others.map((a) => a.name).join(', ')}`) : null,
    showPeople ? h('span', { class: 'with' }, personBadge(t.assignees[0]?.name), t.assignees.map((a) => a.name).join(', ')) : null,
    t.request ? h('span', { class: 'small', style: { color: '#6a4700', fontWeight: 600 } }, `New date asked: ${fmtYmd(t.request.newDate)}`) : null,
    h('div', { class: 'task-meta' }, dueLine(t), statusPill(t)));
}

function taskGroups(tasks, opts) {
  const plain = tasks.filter((t) => !t.eventId);
  const byEvent = new Map();
  for (const t of tasks.filter((t) => t.eventId)) {
    if (!byEvent.has(t.eventId)) byEvent.set(t.eventId, []);
    byEvent.get(t.eventId).push(t);
  }
  const out = [];
  if (plain.length) out.push(h('div', { class: 'card-label group-label' }, 'Tasks'), h('ul', { class: 'card task-list' }, plain.map((t) => taskRow(t, opts))));
  if (byEvent.size) {
    out.push(h('div', { class: 'card-label group-label' }, 'For events'));
    for (const list of byEvent.values()) {
      out.push(h('div', { class: 'card task-list', style: { marginBottom: '12px' } }, h('div', { style: { padding: '16px 0 4px' } }, eventTag(list[0])), h('ul', { class: 'plain' }, list.map((t) => taskRow(t, opts)))));
    }
  }
  return out;
}

async function renderTasks(show) {
  loading('tasks');
  try {
    const { tasks } = await api('/tasks');
    const filter = ['open', 'done'].includes(show) ? show : 'all';
    const open = tasks.filter((t) => t.status !== 'done');
    const done = tasks.filter((t) => t.status === 'done');
    const shown = filter === 'open' ? open : filter === 'done' ? done : tasks;
    layout('tasks', [
      h('div', { class: 'eyebrow' }, state.me.name),
      h('div', { class: 'page-head' }, h('h1', {}, 'My tasks'),
        state.me.isAdmin ? h('a', { class: 'btn primary', href: '#/tasks/new' }, icon('plus', { size: 18, stroke: 2.2 }), 'New task') : null),
      state.me.isAdmin ? h('nav', { class: 'seg', 'aria-label': 'Tasks', style: { marginTop: '14px' } },
        h('a', { href: '#/tasks', 'aria-current': 'page' }, 'Mine'), h('a', { href: '#/tasks/team' }, 'Team')) : null,
      h('div', { class: 'filters' },
        [['all', `All ${tasks.length}`], ['open', `Open ${open.length}`], ['done', `Done ${done.length}`]].map(([k, label]) =>
          h('a', { class: 'filter', href: k === 'all' ? '#/tasks' : `#/tasks?show=${k}`, 'aria-pressed': String(filter === k) }, label))),
      shown.length ? taskGroups(shown) : h('div', { class: 'empty' }, filter === 'done' ? 'Nothing completed yet.' : tasks.length ? 'All done. Nice work!' : `No tasks for you yet. When ${state.me.adminName} assigns one, it shows up here.`),
    ]);
  } catch (e) { hubError('tasks', e); }
}

async function renderTask(id) {
  loading('tasks');
  try {
    const { task: t, canEdit, isMine } = await api(`/tasks/${id}`);
    const others = t.assignees.filter((a) => a.personId !== state.me.personId);
    const canStatus = isMine || canEdit;
    const setStatus = async (status) => {
      try {
        await api(`/tasks/${id}/status`, { method: 'POST', body: { status } });
        if (status === 'done') toast('Marked complete. Thank you!');
        renderTask(id);
      } catch (err) { toast(err.message); }
    };
    const statusBox = h('section', { class: 'card', style: { marginTop: '18px' } },
      h('div', { class: 'card-label' }, 'Status'),
      h('div', { class: 'lights', role: 'radiogroup', 'aria-label': 'Status' }, Object.entries(TASK_STATUS).map(([k, s]) =>
        h('button', { type: 'button', class: 'light ' + s.cls, role: 'radio', 'aria-checked': String(t.status === k), disabled: !canStatus, onclick: () => t.status !== k && setStatus(k) },
          h('span', { class: 'lamp' }, k === 'todo' ? null : icon(k === 'done' ? 'check' : 'clock', { size: 15, stroke: 2.4, color: '#fff' })), s.label))));
    layout('tasks', [
      backLink(canEdit && !isMine ? '#/tasks/team' : '#/tasks', canEdit && !isMine ? 'Team tasks' : 'My tasks'),
      eventTag(t) ? h('div', {}, eventTag(t)) : null,
      h('h1', { class: 'task-h1' }, t.title),
      h('div', { class: 'row muted', style: { gap: '16px', marginTop: '14px', fontSize: '14px', flexWrap: 'wrap' } },
        dueLine(t), h('span', { class: 'row', style: { gap: '6px' } }, personBadge(state.me.adminName), `Assigned by ${state.me.adminName}`)),
      t.request ? h('div', { class: 'card banner amber', role: 'status' },
        h('p', {}, `${t.request.personId === state.me.personId ? 'You asked' : t.request.by + ' asked'} to move this to ${fmtYmd(t.request.newDate)}. ${canEdit ? '' : `Waiting for ${state.me.adminName}.`}`),
        canEdit ? h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: () => decide(t.request.id, true, () => renderTask(id)) }, 'Approve'),
          h('button', { class: 'btn', onclick: () => decide(t.request.id, false, () => renderTask(id)) }, 'Decline')) : null) : null,
      statusBox,
      t.details ? h('section', { class: 'card', style: { marginTop: '12px' } }, h('div', { class: 'card-label' }, 'Details'), h('p', { class: 'prose' }, t.details)) : null,
      t.assignees.length > 1 || !isMine ? h('section', { class: 'card', style: { marginTop: '12px' } },
        h('div', { class: 'card-label' }, isMine ? 'Shared with' : 'Assigned to'),
        h('div', { class: 'row', style: { flexWrap: 'wrap', marginTop: '10px' } }, (isMine ? others : t.assignees).map((a) => h('span', { class: 'person-chip' }, personBadge(a.name, { size: 'md' }), a.name))),
        t.shared ? h('p', { class: 'small muted', style: { margin: '10px 0 0' } }, 'Appears on each of their lists with one shared status.') : null) : null,
      h('div', { class: 'stack', style: { marginTop: '16px' } },
        canStatus && t.status !== 'done' ? h('button', { class: 'btn primary big', onclick: () => setStatus('done') }, icon('check', { stroke: 2.2 }), 'Mark complete') : null,
        isMine && t.status !== 'done' ? h('a', { class: 'btn big', href: `#/tasks/${id}/propose` }, icon('calendar', { stroke: 1.9 }), 'Propose new date') : null,
        canEdit && t.status !== 'done' && others.length ? h('a', { class: 'btn big', href: `#/tasks/${id}/nudge` }, icon('bell', { stroke: 1.9 }), 'Send a nudge') : null,
        canEdit ? editDue(t) : null,
        canEdit ? h('button', { class: 'btn plain big', onclick: async () => {
          if (!window.confirm('Delete this task for everyone?')) return;
          try { await api(`/tasks/${id}`, { method: 'DELETE', body: {} }); toast('Task deleted'); location.hash = '#/tasks/team'; } catch (err) { toast(err.message); }
        } }, icon('trash'), 'Delete task') : null),
    ]);
  } catch (e) { hubError('tasks', e); }
}

function editDue(t) {
  const input = h('input', { type: 'date', value: t.due || '', 'aria-label': 'Due date' });
  return h('div', { class: 'card row', style: { gap: '10px', flexWrap: 'wrap' } },
    h('span', { style: { fontWeight: 600, flex: '1 1 100%' } }, 'Change due date'),
    h('div', { style: { flex: '1 1 160px' } }, input),
    h('button', { class: 'btn', onclick: async () => {
      try { await api(`/tasks/${t.id}`, { method: 'PATCH', body: { due: input.value || null } }); toast('Due date changed'); renderTask(t.id); } catch (err) { toast(err.message); }
    } }, 'Save'));
}

async function decide(requestId, approve, after) {
  try {
    await api(`/requests/${requestId}`, { method: 'POST', body: { approve } });
    toast(approve ? 'New date approved' : 'Request declined');
    after();
  } catch (err) { toast(err.message); }
}

async function renderPropose(id) {
  loading('tasks');
  try {
    const { task: t } = await api(`/tasks/${id}`);
    const today = ymdToday();
    const input = h('input', { type: 'date', id: 'newdate', min: today, value: t.due && t.due >= today ? ymdAdd(t.due, 7) : ymdAdd(today, 1) });
    const reason = h('textarea', { id: 'reason', placeholder: `A short reason for ${state.me.adminName}`, maxlength: 1000, style: { minHeight: '100px' } });
    const quick = (label, ymd) => h('button', { type: 'button', class: 'filter', onclick: () => { input.value = ymd; } }, label);
    const send = h('button', { class: 'btn primary big', type: 'submit' }, icon('send', { stroke: 1.9 }), `Send to ${state.me.adminName}`);
    layout('tasks', [
      backLink(`#/tasks/${id}`, 'Task'),
      h('h1', { class: 'task-h1' }, 'Propose a new date'),
      h('section', { class: 'card', style: { marginTop: '16px' } },
        eventTag(t) ? h('div', { style: { marginBottom: '8px' } }, eventTag(t)) : null,
        h('div', { style: { fontWeight: 600, fontSize: '17px' } }, t.title),
        h('div', { class: 'small muted', style: { marginTop: '4px' } }, t.due ? `Currently due ${fmtYmd(t.due)}` : 'No due date yet')),
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        send.disabled = true;
        try {
          await api(`/tasks/${id}/propose`, { method: 'POST', body: { date: input.value, reason: reason.value } });
          toast(`Sent to ${state.me.adminName}`);
          location.hash = `#/tasks/${id}`;
        } catch (err) { toast(err.message); send.disabled = false; }
      } },
        h('label', { class: 'field', for: 'newdate' }, h('span', {}, 'New date')), input,
        h('div', { class: 'filters' }, quick('Tomorrow', ymdAdd(today, 1)), quick('Next week', ymdAdd(t.due && t.due >= today ? t.due : today, 7)), quick('In 2 weeks', ymdAdd(t.due && t.due >= today ? t.due : today, 14))),
        h('label', { class: 'field', for: 'reason' }, h('span', {}, 'Reason')), reason,
        h('p', { class: 'small muted' }, `${state.me.adminName} will get this to approve. The due date stays as it is until then.`),
        send),
    ]);
  } catch (e) { hubError('tasks', e); }
}

function nudgeText(t, name) {
  return `Hi ${name}, a quick nudge on “${t.title}”${t.due ? `, due ${fmtYmd(t.due)}` : ''}. Can you update the status, or propose a new date?`;
}

async function renderNudge(id) {
  loading('tasks');
  try {
    const { task: t } = await api(`/tasks/${id}`);
    const to = t.assignees.filter((a) => a.personId !== state.me.personId);
    const msg = h('textarea', { id: 'msg', maxlength: 500, style: { minHeight: '120px' } });
    msg.value = nudgeText(t, to.length === 1 ? to[0].name.replace(/^Ps /, '') : 'team');
    const email = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': 'false', 'aria-label': 'Also email' , onclick: () => email.setAttribute('aria-checked', String(email.getAttribute('aria-checked') !== 'true')) });
    const send = h('button', { class: 'btn primary big', type: 'submit' }, icon('bell', { stroke: 1.9 }), 'Send push notification');
    layout('tasks', [
      backLink(`#/tasks/${id}`, 'Task'),
      h('h1', { class: 'task-h1' }, 'Send a nudge'),
      h('section', { class: 'card', style: { marginTop: '16px' } },
        to.map((a) => h('div', { class: 'row', style: { gap: '12px', marginBottom: '10px' } }, personBadge(a.name, { size: 'lg' }), h('div', {}, h('div', { style: { fontWeight: 600 } }, a.name), h('div', { class: 'small muted' }, 'Push notification to their phone')))),
        h('div', { class: 'well', style: { marginTop: '6px' } }, eventTag(t), h('div', { style: { fontWeight: 600, marginTop: t.eventId ? '8px' : 0 } }, t.title), h('div', { class: 'small', style: { color: t.overdue ? 'var(--needs)' : 'var(--muted)', marginTop: '4px', fontWeight: 600 } }, t.overdue ? `Overdue · was ${fmtYmd(t.due)}` : t.due ? `Due ${fmtYmd(t.due)}` : 'No due date'))),
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        send.disabled = true;
        try {
          const r = await api(`/tasks/${id}/nudge`, { method: 'POST', body: { message: msg.value, email: email.getAttribute('aria-checked') === 'true' } });
          const emailed = (r.email || []).filter((x) => x.sent).length;
          toast(r.push ? `Nudge sent${emailed ? ' and emailed' : ''}` : emailed ? 'Emailed. Their phone doesn’t have notifications on yet.' : 'Saved. Their phone doesn’t have notifications on yet, so they’ll see it next time they open the hub.');
          location.hash = '#/tasks/team';
        } catch (err) { toast(err.message); send.disabled = false; }
      } },
        h('label', { class: 'field', for: 'msg' }, h('span', {}, 'Message')), msg,
        h('div', { class: 'card toggle-row' }, h('div', {}, h('div', { style: { fontWeight: 600 } }, 'Also email'), h('div', { class: 'small muted' }, 'Same message, as a backup')), email),
        h('div', { style: { marginTop: '18px' } }, send)),
    ]);
  } catch (e) { hubError('tasks', e); }
}

async function renderTeam() {
  loading('tasks');
  try {
    const d = await api('/team');
    const nudgeAll = async (btn) => {
      btn.disabled = true;
      let n = 0;
      for (const t of d.overdue) {
        const first = t.assignees.find((a) => a.personId !== state.me.personId);
        if (!first) continue;
        try { await api(`/tasks/${t.id}/nudge`, { method: 'POST', body: { message: nudgeText(t, first.name.replace(/^Ps /, '')) } }); n++; } catch {}
      }
      toast(`Nudged ${plural(n, 'task')}`);
      renderTeam();
    };
    layout('tasks', [
      h('div', { class: 'eyebrow' }, state.me.adminName),
      h('div', { class: 'page-head' }, h('h1', {}, 'Tasks across the team'), h('a', { class: 'btn primary', href: '#/tasks/new' }, icon('plus', { size: 18, stroke: 2.2 }), 'New task')),
      h('nav', { class: 'seg', 'aria-label': 'Tasks', style: { marginTop: '14px' } }, h('a', { href: '#/tasks' }, 'Mine'), h('a', { href: '#/tasks/team', 'aria-current': 'page' }, 'Team')),
      h('div', { class: 'stats four' },
        h('div', { class: 'card stat' }, h('b', {}, String(d.stats.open)), h('span', {}, 'Tasks open')),
        h('div', { class: 'card stat' }, h('b', {}, String(d.stats.doing)), h('span', {}, 'In progress')),
        h('div', { class: 'card stat' }, h('b', { style: { color: '#1b7a38' } }, String(d.stats.doneThisMonth)), h('span', {}, 'Complete this month')),
        h('div', { class: 'card stat' }, h('b', { style: { color: 'var(--needs)' } }, String(d.stats.overdue)), h('span', {}, 'Overdue'))),
      d.requests.length ? h('section', { class: 'card', style: { marginTop: '18px' } },
        h('div', { class: 'row', style: { gap: '10px', flexWrap: 'wrap' } }, h('h2', { style: { fontSize: '18px' } }, 'Waiting for your approval'), h('span', { class: 'pill doing' }, h('span', { class: 'lamp' }), plural(d.requests.length, 'date request'))),
        d.requests.map((t) => h('div', { class: 'req' },
          personBadge(t.request.by, { size: 'lg' }),
          h('div', { style: { flex: '1 1 220px', minWidth: 0 } },
            h('a', { class: 'task-title', href: `#/tasks/${t.id}`, style: { fontSize: '15px' } }, t.title),
            h('div', { class: 'small muted', style: { marginTop: '4px' } }, `${t.request.by} · `, t.request.oldDate ? h('s', {}, fmtYmd(t.request.oldDate)) : 'no date', ' → ', h('b', { style: { color: 'var(--accent)' } }, fmtYmd(t.request.newDate))),
            t.request.reason ? h('div', { class: 'small', style: { marginTop: '6px' } }, `“${t.request.reason}”`) : null),
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', onclick: () => decide(t.request.id, true, renderTeam) }, icon('check', { stroke: 2.2 }), 'Approve'),
            h('button', { class: 'btn', onclick: () => decide(t.request.id, false, renderTeam) }, 'Decline'))))) : null,
      h('section', { class: 'card', style: { marginTop: '18px' } },
        h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'wrap' } }, h('h2', { style: { fontSize: '18px' } }, 'By leader'),
          h('div', { class: 'row small muted', style: { gap: '12px' } }, h('span', { class: 'key done' }, 'Done'), h('span', { class: 'key doing' }, 'In progress'), h('span', { class: 'key todo' }, 'Not started'))),
        h('div', { class: 'table-box' }, h('table', { class: 'leaders' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Leader'), h('th', { scope: 'col' }, 'Progress'), h('th', { scope: 'col' }, 'Late'))),
          h('tbody', {}, d.leaders.map((l) => {
            const total = l.done + l.doing + l.todo;
            return h('tr', {},
              h('th', { scope: 'row' }, h('span', { class: 'row', style: { gap: '10px' } }, personBadge(l.name, { size: 'md' }), l.name)),
              h('td', { style: { width: '50%', minWidth: '160px' } }, total ? h('div', { class: 'stack-bar', role: 'img', 'aria-label': `${l.done} done, ${l.doing} in progress, ${l.todo} not started` },
                l.done ? h('span', { class: 'done', style: { flex: l.done } }, String(l.done)) : null,
                l.doing ? h('span', { class: 'doing', style: { flex: l.doing } }, String(l.doing)) : null,
                l.todo ? h('span', { class: 'todo', style: { flex: l.todo } }, String(l.todo)) : null) : h('span', { class: 'small muted' }, 'No tasks')),
              h('td', {}, l.overdue ? h('span', { style: { color: 'var(--needs)', fontWeight: 600 } }, `${l.overdue} overdue`) : h('span', { class: 'muted' }, 'None')));
          }))))),
      h('section', { class: 'card', style: { marginTop: '18px' } },
        h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'wrap' } }, h('h2', { style: { fontSize: '18px' } }, 'Needs a nudge'),
          d.overdue.length > 1 ? h('button', { class: 'btn', onclick: (e) => nudgeAll(e.currentTarget) }, icon('bell', { stroke: 1.9 }), `Nudge all ${d.overdue.length}`) : null),
        d.overdue.length ? h('ul', { class: 'plain' }, d.overdue.map((t) => h('li', { class: 'req' },
          personBadge(t.assignees[0]?.name, { size: 'lg' }),
          h('div', { style: { flex: '1 1 220px', minWidth: 0 } },
            h('a', { class: 'task-title', href: `#/tasks/${t.id}`, style: { fontSize: '15px' } }, t.title),
            h('div', { class: 'small muted', style: { marginTop: '4px' } }, `${t.assignees.map((a) => a.name).join(', ')} · was due ${fmtYmd(t.due)}${t.nudgedAt ? ` · nudged ${relDay(t.nudgedAt)}` : ''}`),
            t.eventId ? h('div', { style: { marginTop: '6px' } }, eventTag(t)) : null),
          h('div', { class: 'row' }, statusPill(t), h('a', { class: 'btn', href: `#/tasks/${t.id}/nudge` }, icon('bell', { stroke: 1.9 }), 'Nudge'))))) : h('p', { class: 'muted small' }, 'Nothing overdue. Everyone is on track.')),
    ], { wide: true });
  } catch (e) { hubError('tasks', e); }
}

async function renderNewTask(params) {
  loading('tasks');
  try {
    if (!state.me.isAdmin) return renderTasks();
    const [{ leaders }, { upcoming }] = await Promise.all([api('/leaders'), api('/events')]);
    const picked = new Set();
    const title = h('input', { type: 'text', id: 'ttitle', maxlength: 200, required: true, placeholder: 'What needs doing?' });
    const details = h('textarea', { id: 'tdetails', maxlength: 4000, placeholder: 'Anything they need to know (optional)', style: { minHeight: '90px' } });
    const due = h('input', { type: 'date', id: 'tdue', min: ymdToday() });
    const eventSel = h('select', { id: 'tevent' }, h('option', { value: '' }, 'Not for an event'), upcoming.map((e) => h('option', { value: e.id, selected: String(e.id) === params.get('event') ? true : null }, `${e.title} · ${fmtYmd(e.date)}`)));
    const shared = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': 'true', 'aria-label': 'Shared task', onclick: () => shared.setAttribute('aria-checked', String(shared.getAttribute('aria-checked') !== 'true')) });
    const sharedRow = h('div', { class: 'card toggle-row', hidden: true }, h('div', {}, h('div', { style: { fontWeight: 600 } }, 'Shared task'), h('div', { class: 'small muted' }, 'One task with one shared status. Turn off to give each person their own copy.')), shared);
    const chips = h('div', { class: 'assign' }, leaders.map((l) => {
      const b = h('button', { type: 'button', class: 'assign-chip', 'aria-pressed': 'false', onclick: () => {
        picked.has(l.personId) ? picked.delete(l.personId) : picked.add(l.personId);
        b.setAttribute('aria-pressed', String(picked.has(l.personId)));
        sharedRow.hidden = picked.size < 2;
      } }, personBadge(l.name, { size: 'md' }), l.name);
      return b;
    }));
    const submit = h('button', { class: 'btn primary big', type: 'submit' }, 'Assign task');
    layout('tasks', [
      backLink(params.get('event') ? `#/events/${params.get('event')}` : '#/tasks/team', params.get('event') ? 'Event' : 'Tasks'),
      h('h1', { class: 'task-h1' }, 'New task'),
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        submit.disabled = true;
        try {
          await api('/tasks', { method: 'POST', body: { title: title.value, details: details.value, due: due.value || null, assignees: [...picked], eventId: eventSel.value || null, shared: shared.getAttribute('aria-checked') === 'true' } });
          toast('Task assigned');
          location.hash = eventSel.value ? `#/events/${eventSel.value}` : '#/tasks/team';
        } catch (err) { toast(err.message); submit.disabled = false; }
      } },
        h('label', { class: 'field', for: 'ttitle' }, h('span', {}, 'Task')), title,
        h('div', { class: 'field-label', style: { marginTop: '20px' } }, 'Assign to'), chips,
        h('label', { class: 'field', for: 'tdue' }, h('span', {}, 'Due date')), due,
        h('label', { class: 'field', for: 'tevent' }, h('span', {}, 'For an event')), eventSel,
        h('div', { style: { marginTop: '16px' } }, sharedRow),
        h('label', { class: 'field', for: 'tdetails' }, h('span', {}, 'Details')), details,
        h('div', { style: { marginTop: '20px' } }, submit)),
    ]);
  } catch (e) { hubError('tasks', e); }
}

// ----- Events -----

function eventCard(e) {
  const d = new Date(e.date + 'T00:00:00Z');
  return h('li', {}, h('a', { class: 'card event-card', href: `#/events/${e.id}` },
    h('span', { class: 'datebox', 'aria-hidden': 'true' }, h('span', {}, d.toLocaleDateString('en-AU', { month: 'short', timeZone: 'UTC' })), h('b', {}, String(d.getUTCDate()))),
    h('span', { style: { flex: 1, minWidth: 0 } },
      h('span', { class: 'person-name', style: { display: 'block' } }, e.title),
      h('span', { class: 'small muted', style: { display: 'block', marginTop: '3px' } }, [fmtYmd(e.date, { weekday: 'long' }), fmtTime(e.time), e.location].filter(Boolean).join(' · ')),
      e.taskCount ? h('span', { class: 'mini-progress' }, h('span', { class: 'bar' }, h('span', { style: { width: `${Math.round((e.doneCount / e.taskCount) * 100)}%` } })), `${e.doneCount} of ${e.taskCount} tasks done`) : null),
    e.overdueCount ? h('span', { class: 'pill overdue' }, h('span', { class: 'lamp' }), `${e.overdueCount} late`) : null));
}

async function renderEvents() {
  loading('events');
  try {
    const { upcoming, past } = await api('/events');
    layout('events', [
      h('div', { class: 'page-head' }, h('h1', {}, 'Events'), state.me.isAdmin ? h('a', { class: 'btn primary', href: '#/events/new' }, icon('plus', { size: 18, stroke: 2.2 }), 'New event') : null),
      upcoming.length ? h('ul', { class: 'list' }, upcoming.map(eventCard)) : h('div', { class: 'empty' }, state.me.isAdmin ? 'No events coming up. Add one to keep its files, notes and tasks together.' : 'No events coming up.'),
      past.length ? h('details', { class: 'past' }, h('summary', {}, `Past events · ${past.length}`), h('ul', { class: 'list' }, past.map(eventCard))) : null,
    ]);
  } catch (e) { hubError('events', e); }
}

async function renderEventForm(id) {
  loading('events');
  try {
    if (!state.me.isAdmin) return renderEvents();
    const existing = id ? (await api(`/events/${id}`)).event : null;
    const f = {
      title: h('input', { type: 'text', id: 'etitle', maxlength: 200, required: true, value: existing?.title || '', placeholder: 'Christmas Eve Service' }),
      date: h('input', { type: 'date', id: 'edate', required: true, value: existing?.date || '' }),
      time: h('input', { type: 'time', id: 'etime', value: existing?.time || '' }),
      location: h('input', { type: 'text', id: 'eloc', maxlength: 200, value: existing?.location || '', placeholder: 'Main hall' }),
      notes: h('textarea', { id: 'enotes', maxlength: 8000, placeholder: 'Anything everyone should know (optional)' }),
    };
    if (existing) f.notes.value = existing.notes || '';
    const submit = h('button', { class: 'btn primary big', type: 'submit' }, existing ? 'Save changes' : 'Create event');
    layout('events', [
      backLink(existing ? `#/events/${id}` : '#/events', existing ? 'Event' : 'Events'),
      h('h1', { class: 'task-h1' }, existing ? 'Edit event' : 'New event'),
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        submit.disabled = true;
        const body = { title: f.title.value, date: f.date.value, time: f.time.value, location: f.location.value, notes: f.notes.value };
        try {
          if (existing) { await api(`/events/${id}`, { method: 'PATCH', body }); location.hash = `#/events/${id}`; }
          else { const r = await api('/events', { method: 'POST', body }); location.hash = `#/events/${r.id}`; }
          toast(existing ? 'Event saved' : 'Event created');
        } catch (err) { toast(err.message); submit.disabled = false; }
      } },
        h('label', { class: 'field', for: 'etitle' }, h('span', {}, 'Event name')), f.title,
        h('div', { class: 'two' }, h('div', {}, h('label', { class: 'field', for: 'edate' }, h('span', {}, 'Date')), f.date), h('div', {}, h('label', { class: 'field', for: 'etime' }, h('span', {}, 'Start time')), f.time)),
        h('label', { class: 'field', for: 'eloc' }, h('span', {}, 'Where')), f.location,
        h('label', { class: 'field', for: 'enotes' }, h('span', {}, 'Notes')), f.notes,
        h('div', { style: { marginTop: '20px' } }, submit)),
    ]);
  } catch (e) { hubError('events', e); }
}

function fileSize(n) {
  if (!n) return '';
  return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}
function fileKind(a) {
  if (a.kind === 'link') return 'Link';
  const t = a.contentType || '';
  if (t === 'application/pdf') return 'PDF';
  if (t.startsWith('image/')) return 'Picture';
  if (/sheet|excel|csv/.test(t)) return 'Spreadsheet';
  if (/word|document|text/.test(t)) return 'Document';
  if (/presentation|powerpoint/.test(t)) return 'Slides';
  return 'File';
}

async function renderEvent(id) {
  loading('events');
  try {
    const { event: e, tasks, assets, canEdit } = await api(`/events/${id}`);
    const done = tasks.filter((t) => t.status === 'done').length;
    const fileInput = h('input', { type: 'file', class: 'visually-hidden', id: 'upload', onchange: async () => {
      const file = fileInput.files[0];
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) return toast('Files can be up to 25 MB.');
      toast(`Uploading ${file.name}…`);
      try {
        const res = await fetch(`/api/events/${id}/files`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        toast('File added');
        renderEvent(id);
      } catch (err) { toast(err.message); }
    } });
    const linkForm = h('form', { class: 'link-form', hidden: true, onsubmit: async (ev) => {
      ev.preventDefault();
      try {
        await api(`/events/${id}/links`, { method: 'POST', body: { url: linkForm.querySelector('[name=url]').value, name: linkForm.querySelector('[name=name]').value } });
        toast('Link added');
        renderEvent(id);
      } catch (err) { toast(err.message); }
    } },
      h('label', { class: 'field', style: { marginTop: '12px' } }, h('span', {}, 'Link'), h('input', { type: 'url', name: 'url', required: true, placeholder: 'https://' })),
      h('label', { class: 'field', style: { marginTop: '12px' } }, h('span', {}, 'Name (optional)'), h('input', { type: 'text', name: 'name', maxlength: 200, placeholder: 'Run sheet' })),
      h('div', { class: 'row', style: { marginTop: '12px' } }, h('button', { class: 'btn primary', type: 'submit' }, 'Add link'), h('button', { class: 'btn plain', type: 'button', onclick: () => { linkForm.hidden = true; } }, 'Cancel')));

    const notesView = h('p', { class: 'prose' }, e.notes || (canEdit ? 'No notes yet.' : 'No notes yet.'));
    const notesEdit = h('textarea', { maxlength: 8000, hidden: true, 'aria-label': 'Event notes' });
    notesEdit.value = e.notes || '';
    const notesSave = h('div', { class: 'row', hidden: true, style: { marginTop: '10px' } },
      h('button', { class: 'btn primary', onclick: async () => {
        try { await api(`/events/${id}`, { method: 'PATCH', body: { notes: notesEdit.value } }); toast('Notes saved'); renderEvent(id); } catch (err) { toast(err.message); }
      } }, 'Save notes'),
      h('button', { class: 'btn plain', onclick: () => { notesEdit.hidden = true; notesSave.hidden = true; notesView.hidden = false; } }, 'Cancel'));

    layout('events', [
      backLink('#/events', 'Events'),
      h('div', { class: 'eyebrow', style: { color: '#6b4400' } }, fmtYmd(e.date, { weekday: 'long', day: 'numeric', month: 'long' })),
      h('div', { class: 'page-head' }, h('h1', {}, e.title),
        canEdit ? h('a', { class: 'btn plain icon', href: `#/events/${id}/edit`, 'aria-label': 'Edit event' }, icon('edit')) : null),
      h('div', { class: 'muted', style: { fontSize: '14px', marginTop: '6px' } }, [fmtTime(e.time), e.location].filter(Boolean).join(' · ') || ' '),
      tasks.length ? h('div', { class: 'mini-progress big' }, h('span', { class: 'bar' }, h('span', { style: { width: `${Math.round((done / tasks.length) * 100)}%` } })), `${done} of ${tasks.length} tasks done`) : null,
      h('div', { class: 'cols' },
        h('div', {},
          h('section', { class: 'card', style: { marginTop: '16px' } },
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'card-label' }, 'Files and links'),
              h('div', { class: 'row' },
                h('label', { class: 'btn small-btn', for: 'upload' }, icon('plus', { size: 16, stroke: 2.2 }), 'File'), fileInput,
                h('button', { class: 'btn small-btn', type: 'button', onclick: () => { linkForm.hidden = false; linkForm.querySelector('input').focus(); } }, icon('link', { size: 16 }), 'Link'))),
            linkForm,
            assets.length ? h('ul', { class: 'plain' }, assets.map((a) => h('li', { class: 'asset' },
              h('span', { class: 'asset-icon', 'aria-hidden': 'true' }, icon(a.kind === 'link' ? 'link' : 'file', { size: 18, color: '#0f4c80' })),
              h('a', { class: 'asset-name', href: a.url, target: '_blank', rel: 'noopener noreferrer' }, h('span', {}, a.name), h('span', { class: 'small muted' }, [fileKind(a), fileSize(a.size), a.addedBy, relDay(a.createdAt)].filter(Boolean).join(' · '))),
              a.canDelete ? h('button', { class: 'btn plain icon', 'aria-label': `Remove ${a.name}`, onclick: async () => {
                if (!window.confirm(`Remove ${a.name}?`)) return;
                try { await api(`/assets/${a.id}`, { method: 'DELETE', body: {} }); renderEvent(id); } catch (err) { toast(err.message); }
              } }, icon('trash', { size: 17 })) : null))) : h('p', { class: 'small muted' }, 'No files yet. Add the run sheet, rosters or anything else people need.')),
          h('section', { class: 'card', style: { marginTop: '12px' } },
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'card-label' }, 'Notes'),
              canEdit ? h('button', { class: 'btn small-btn', onclick: () => { notesView.hidden = true; notesEdit.hidden = false; notesSave.hidden = false; notesEdit.focus(); } }, icon('edit', { size: 15 }), 'Edit') : null),
            notesView, notesEdit, notesSave,
            e.notesAt ? h('div', { class: 'small muted', style: { marginTop: '8px' } }, `Edited by ${e.notesByName || 'someone'} · ${relDay(e.notesAt)}`) : null)),
        h('section', { class: 'card', style: { marginTop: '16px' } },
          h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'card-label' }, 'Tasks'),
            canEdit ? h('a', { class: 'btn small-btn', href: `#/tasks/new?event=${id}` }, icon('plus', { size: 16, stroke: 2.2 }), 'Add task') : null),
          tasks.length ? h('ul', { class: 'plain' }, tasks.map((t) => h('li', { class: 'event-task' },
            personBadge(t.assignees[0]?.name, { size: 'md' }),
            h('div', { style: { flex: 1, minWidth: 0 } }, h('a', { class: 'task-title', href: `#/tasks/${t.id}`, style: { fontSize: '15px' } }, t.title),
              h('div', { class: 'small muted' }, `${t.assignees.map((a) => a.name).join(', ')} · ${t.status === 'done' ? 'done' : t.overdue ? 'was due ' + fmtYmd(t.due) : t.due ? 'due ' + fmtYmd(t.due) : 'no date'}`)),
            statusPill(t)))) : h('p', { class: 'small muted' }, 'No tasks for this event yet.'))),
      canEdit ? h('button', { class: 'btn plain', style: { marginTop: '24px' }, onclick: async () => {
        if (!window.confirm(`Delete ${e.title}? Its files are removed too. Its tasks stay, without the event.`)) return;
        try { await api(`/events/${id}`, { method: 'DELETE', body: {} }); toast('Event deleted'); location.hash = '#/events'; } catch (err) { toast(err.message); }
      } }, icon('trash'), 'Delete event') : null,
    ], { wide: true });
  } catch (e) { hubError('events', e); }
}

// ----- Minutes -----

// Circleback writes Markdown. Shown as plain text blocks (never as HTML).
function markdownBlocks(md) {
  const strip = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1');
  const out = [];
  let list = null;
  for (const raw of String(md || '').split('\n')) {
    const line = raw.trimEnd();
    const bullet = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(line);
    if (bullet) {
      if (!list) out.push((list = h('ul', { class: 'md-list' })));
      list.append(h('li', {}, strip(bullet[1])));
      continue;
    }
    list = null;
    if (!line.trim()) continue;
    const head = /^#{1,6}\s+(.*)$/.exec(line);
    out.push(head ? h('h3', { class: 'md-h' }, strip(head[1])) : h('p', { class: 'prose' }, strip(line)));
  }
  return out;
}
function minutesWhen(m) {
  return `${new Date(m.startedAt).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}${m.durationMin ? ` · ${m.durationMin} min` : ''}`;
}
function attendeeFaces(list) {
  const named = list.filter((a) => a.name || a.email);
  return h('span', { class: 'faces' }, named.slice(0, 4).map((a) => personBadge(a.name || a.email)), named.length > 4 ? h('span', { class: 'badge sm more' }, `+${named.length - 4}`) : null);
}

async function renderMinutes() {
  loading('minutes');
  try {
    const { minutes, connected } = await api('/minutes');
    layout('minutes', [
      h('div', { class: 'eyebrow' }, connected ? 'From Circleback' : 'Meeting minutes'),
      h('div', { class: 'page-head' }, h('h1', {}, 'Minutes')),
      minutes.length ? h('ul', { class: 'list' }, minutes.map((m) => h('li', {}, h('a', { class: 'card minutes-card', href: `#/minutes/${m.id}` },
        h('span', { class: 'person-name' }, m.title),
        h('span', { class: 'small muted' }, minutesWhen(m)),
        m.notes ? h('span', { class: 'preview' }, m.notes.replace(/[#*_`>\[\]]/g, '').replace(/\(http[^)]*\)/g, '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 2).join(' ')) : null,
        h('span', { class: 'row', style: { justifyContent: 'space-between', marginTop: '6px' } }, attendeeFaces(m.attendees), m.itemCount ? h('span', { class: 'small', style: { fontWeight: 600 } }, plural(m.itemCount, 'action item')) : null)))))
        : h('div', { class: 'empty' },
          h('p', {}, connected ? 'No meetings yet. After your next meeting with Circleback, the notes and action items appear here.' : 'Minutes aren’t connected yet.'),
          !connected && state.me.isAdmin ? h('a', { class: 'btn', href: '#/settings' }, 'How to connect Circleback') : null),
    ]);
  } catch (e) { hubError('minutes', e); }
}

async function renderMinute(id) {
  loading('minutes');
  try {
    const { minutes: m, canMakeTasks, leaders } = await api(`/minutes/${id}`);
    const guessLeader = (item) => {
      const n = (item.assigneeName || '').toLowerCase();
      if (!n) return null;
      return leaders.find((l) => {
        const ln = l.name.replace(/^Ps /, '').toLowerCase();
        return n === ln || n.split(/\s+/)[0] === ln.split(/\s+/)[0];
      }) || null;
    };
    const itemRow = (it) => {
      const li = h('li', { class: 'action-item' });
      const draw = () => {
        const who = it.assigneeName || it.assigneeEmail;
        li.replaceChildren(...[
          h('div', { style: { flex: '1 1 200px', minWidth: 0 } },
            h('div', { style: { fontWeight: 600, fontSize: '15px' } }, it.title),
            it.description ? h('div', { class: 'small muted', style: { marginTop: '3px' } }, it.description) : null,
            who ? h('div', { class: 'with', style: { marginTop: '8px' } }, personBadge(who), who) : null),
          it.taskId ? h('a', { class: 'pill done', href: `#/tasks/${it.taskId}` }, h('span', { class: 'lamp' }), 'Task created')
            : canMakeTasks ? h('button', { class: 'btn small-btn', onclick: () => openForm() }, icon('plus', { size: 16, stroke: 2.2 }), 'Make task') : null].filter(Boolean));
      };
      const openForm = () => {
        const guess = guessLeader(it);
        const sel = h('select', { 'aria-label': 'Assign to' }, h('option', { value: '' }, 'Choose a leader'), leaders.map((l) => h('option', { value: l.personId, selected: guess?.personId === l.personId ? true : null }, l.name)));
        const due = h('input', { type: 'date', 'aria-label': 'Due date', min: ymdToday() });
        li.replaceChildren(h('form', { class: 'make-task', onsubmit: async (e) => {
          e.preventDefault();
          if (!sel.value) return toast('Choose who it’s for.');
          try {
            const r = await api(`/minutes/${id}/items/${it.id}/task`, { method: 'POST', body: { assignees: [sel.value], due: due.value || null } });
            it.taskId = r.taskId;
            toast('Task created');
            draw();
          } catch (err) { toast(err.message); }
        } },
          h('div', { style: { fontWeight: 600, fontSize: '15px' } }, it.title),
          h('div', { class: 'two', style: { marginTop: '10px' } }, sel, due),
          h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn primary', type: 'submit' }, 'Create task'), h('button', { class: 'btn plain', type: 'button', onclick: draw }, 'Cancel'))));
      };
      draw();
      return li;
    };
    layout('minutes', [
      backLink('#/minutes', 'Minutes'),
      h('h1', { class: 'task-h1' }, m.title),
      h('div', { class: 'row', style: { marginTop: '10px', flexWrap: 'wrap', gap: '12px' } }, attendeeFaces(m.attendees), h('span', { class: 'small muted' }, minutesWhen(m)), h('span', { class: 'chip' }, 'Made by Circleback')),
      h('div', { class: 'cols' },
        h('section', { class: 'card', style: { marginTop: '16px' } }, h('div', { class: 'card-label' }, 'Summary'), m.notes ? markdownBlocks(m.notes) : h('p', { class: 'small muted' }, 'No summary.')),
        h('section', { class: 'card', style: { marginTop: '16px' } },
          h('div', { class: 'card-label' }, 'Action items'),
          m.items.length ? h('ul', { class: 'plain' }, m.items.map(itemRow)) : h('p', { class: 'small muted' }, 'No action items.'),
          m.attendees.length ? [h('div', { class: 'card-label', style: { marginTop: '18px' } }, 'Attendees'), h('p', { class: 'small', style: { lineHeight: '20px' } }, m.attendees.map((a) => a.name || a.email).filter(Boolean).join(', '))] : null)),
    ], { wide: true });
  } catch (e) { hubError('minutes', e); }
}

// ---------- router ----------

async function route() {
  if (!state.me) return;
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) return renderHome();
  if (parts[0] === 'care') return renderWeek();
  if (parts[0] === 'tasks') {
    if (parts[1] === 'new') return renderNewTask(params);
    if (parts[1] === 'team') return state.me.isAdmin ? renderTeam() : renderTasks();
    if (parts[1] && parts[2] === 'propose') return renderPropose(parts[1]);
    if (parts[1] && parts[2] === 'nudge') return renderNudge(parts[1]);
    if (parts[1]) return renderTask(parts[1]);
    return renderTasks(params.get('show'));
  }
  if (parts[0] === 'events') {
    if (parts[1] === 'new') return renderEventForm();
    if (parts[1] && parts[2] === 'edit') return renderEventForm(parts[1]);
    if (parts[1]) return renderEvent(parts[1]);
    return renderEvents();
  }
  if (parts[0] === 'minutes') return parts[1] ? renderMinute(parts[1]) : renderMinutes();
  if (parts[0] === 'people') return renderPeople(parts[1] === 'all');
  if (parts[0] === 'p' && parts[1]) return renderProfile(parts[1]);
  if (parts[0] === 'log' && parts[1]) return renderLog(parts[1], params.get('method'));
  if (parts[0] === 'saved' && parts[1]) return renderSaved(parts[1], params);
  if (parts[0] === 'overview') return state.me.isAdmin ? renderOverview() : renderWeek();
  if (parts[0] === 'settings') return renderSettings();
  return renderHome();
}

async function claimPair() {
  const pair = localStorage.getItem('pair');
  if (!pair) return false;
  const r = await fetch('/api/pair', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pair }) }).catch(() => null);
  if (r && r.ok) { localStorage.removeItem('pair'); return true; }
  return false;
}

async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  try {
    let res = await fetch('/api/me', { credentials: 'same-origin' });
    if (res.status === 401 && (await claimPair())) res = await fetch('/api/me', { credentials: 'same-origin' });
    if (res.status === 401) {
      renderSignIn();
      // Back from signing in (iOS may have finished it in another view): pick it up.
      const retry = async () => {
        if (document.visibilityState !== 'visible' || state.me) return;
        if (await claimPair()) location.reload();
      };
      document.addEventListener('visibilitychange', retry);
      window.addEventListener('focus', retry);
      return;
    }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not reach Planning Center.');
    state.me = await res.json();
    state.config = await (await fetch('/api/config')).json();
    // A notification may open a plain path like /tasks/3: turn it into the app's # route.
    if (location.pathname !== '/' && !location.hash) history.replaceState(null, '', '/#' + location.pathname);
    else if (location.search) history.replaceState(null, '', '/' + location.hash);
    window.addEventListener('hashchange', route);
    route();
  } catch (e) {
    app.replaceChildren(h('div', { class: 'empty' }, h('p', {}, e.message), h('button', { class: 'btn', onclick: () => location.reload() }, 'Try again')));
  }
}

start();
