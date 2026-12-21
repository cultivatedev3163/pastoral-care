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

function layout(active, content, { wide = false } = {}) {
  const links = [['week', '#/', 'This week', 'week'], ['people', '#/people', 'People', 'people']];
  if (state.me?.isAdmin) links.push(['overview', '#/overview', 'Overview', 'chart']);
  links.push(['settings', '#/settings', 'Settings', 'gear']);
  const navLinks = (withIcons) => links.map(([key, href, label, ic]) => h('a', { href, 'aria-current': key === active ? 'page' : null }, withIcons ? icon(ic, { size: 22, stroke: key === active ? 2 : 1.6 }) : null, label));
  const main = h('main', { class: wide ? 'wide' : '', id: 'main' }, content);
  app.replaceChildren(h('div', { class: 'shell' },
    h('aside', { class: 'side' },
      h('div', { class: 'brand' }, h('img', { src: '/cultivate-mark.png', alt: '' }), h('div', {}, h('div', { class: 'eyebrow' }, 'Cultivate Church'), h('strong', {}, 'Church ', h('em', {}, 'Hub')))),
      h('nav', { 'aria-label': 'Main' }, navLinks()),
      h('div', { class: 'who' }, h('div', { class: 'muted' }, 'Signed in as'), h('div', { style: { fontWeight: 600, marginTop: '2px' } }, state.me?.name || ''))),
    main,
    h('nav', { class: 'tabbar', 'aria-label': 'Main' }, navLinks(true))));
  window.scrollTo(0, 0);
  return main;
}

function loading(active) {
  layout(active, h('div', { class: 'loading' }, 'Loading from Planning Center…'));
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
    h('a', { class: 'btn', href: '#/', style: { marginTop: '14px' } }, 'Back to this week')));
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
    h('a', { class: 'btn', href: '#/', style: { marginTop: '14px' } }, 'Back to this week')));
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
  const pushBtn = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(subscribed), 'aria-label': 'Monday reminders on this device', onclick: async () => {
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
      h('h2', { style: { fontSize: '20px' } }, 'Monday reminders'),
      h('p', { class: 'small muted' }, 'Every Monday at 5pm you get an email listing who to reach that week. You can also get a notification on this device.'),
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

// ---------- router ----------

async function route() {
  if (!state.me) return;
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) return renderWeek();
  if (parts[0] === 'people') return renderPeople(parts[1] === 'all');
  if (parts[0] === 'p' && parts[1]) return renderProfile(parts[1]);
  if (parts[0] === 'log' && parts[1]) return renderLog(parts[1], params.get('method'));
  if (parts[0] === 'saved' && parts[1]) return renderSaved(parts[1], params);
  if (parts[0] === 'overview') return state.me.isAdmin ? renderOverview() : renderWeek();
  if (parts[0] === 'settings') return renderSettings();
  return renderWeek();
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
    if (location.search) history.replaceState(null, '', '/' + location.hash);
    window.addEventListener('hashchange', route);
    route();
  } catch (e) {
    app.replaceChildren(h('div', { class: 'empty' }, h('p', {}, e.message), h('button', { class: 'btn', onclick: () => location.reload() }, 'Try again')));
  }
}

start();
