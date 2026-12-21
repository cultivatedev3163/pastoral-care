// A pretend Planning Center for local testing. Fictional people only.
// Run: node test/mock-pco.mjs  (listens on :9999)
import http from 'node:http';

const ADMIN = '117902439';
const LEADERS = { 'Ps Daniel': ADMIN, Catie: '168209178', Greg: '145568768' };
const F = { leader: '1162647', status: '1162648', faith: '1162649', baptised: '1162650', serving: '1162651', group: '1162652', flag: '1162653' };

const people = new Map();
const addPerson = (id, first, last, phone, email) => people.set(id, { id, first, last, phone, email });
addPerson(ADMIN, 'Daniel', 'Pastor', '+61400000001', 'daniel@example.org');
addPerson('168209178', 'Catie', 'Leader', '+61400000002', 'catie@example.org');
addPerson('145568768', 'Greg', 'Leader', '+61400000003', 'greg@example.org');
const names = [['Grace', 'Thompson'], ['Sam', 'Okafor'], ['Lily', 'Chen'], ['Ken', 'Chen'], ['Priya', 'Nair'], ['Tom', 'Walsh'], ['Mark', 'Reyes'], ['Ellie', 'Brooks'], ['Ava', 'Singh'], ['Noah', 'Kim']];
names.forEach(([f, l], i) => addPerson(String(500 + i), f, l, `+6141100000${i}`, `${f.toLowerCase()}@example.org`));

let datumSeq = 1000;
const data = []; // { id, personId, fieldId, value }
const setData = (personId, fieldId, value) => data.push({ id: String(datumSeq++), personId, fieldId, value });
const assign = { 500: 'Catie', 501: 'Catie', 502: 'Catie', 503: 'Catie', 504: 'Catie', 505: 'Ps Daniel', 506: 'Greg', 507: 'Greg', 508: 'Ps Daniel', 509: 'Ps Daniel' };
for (const [pid, l] of Object.entries(assign)) setData(pid, F.leader, l);
setData('500', F.status, 'Needs Care');
setData('501', F.status, 'Steady');
setData('502', F.status, 'Engaged');
setData('506', F.status, 'Urgent');
setData('500', F.faith, 'true');
setData('500', F.baptised, 'true');
for (const k of ['faith', 'baptised', 'group', 'serving']) setData('501', F[k], 'true');

let noteSeq = 9000;
const notes = [];
const day = 86400000;
const addNote = (personId, by, daysAgo, text) => {
  const d = new Date(Date.now() - daysAgo * day).toISOString();
  notes.push({ id: String(noteSeq++), personId, by, text, display_date: d, created_at: d });
};
addNote('500', '168209178', 28, 'Contact: Phone call\n\nMum going in for surgery on the 3rd. Asked for prayer.');
addNote('500', '168209178', 42, 'Contact: Text');
addNote('501', '168209178', 10, 'Contact: Text\n\nDoing well.');
addNote('502', '168209178', 35, 'Contact: In person');
addNote('505', ADMIN, 1, 'Contact: In person\n\nGreat chat after church.');
addNote('506', '145568768', 2, 'Contact: Phone call\n\nIn hospital since Thursday.');
addNote('507', '145568768', 50, 'Contact: Text');

const personJson = (p) => ({
  type: 'Person', id: p.id,
  attributes: { first_name: p.first, last_name: p.last, name: `${p.first} ${p.last}`, avatar: 'https://example.org/no_photo.png', created_at: '2024-01-01T00:00:00Z' },
  relationships: { emails: { data: [{ type: 'Email', id: 'e' + p.id }] }, phone_numbers: { data: [{ type: 'PhoneNumber', id: 'ph' + p.id }] } },
});
const includedFor = (p) => [
  { type: 'Email', id: 'e' + p.id, attributes: { address: p.email, primary: true } },
  { type: 'PhoneNumber', id: 'ph' + p.id, attributes: { number: p.phone, e164: p.phone, primary: true } },
];
const datumJson = (d) => ({ type: 'FieldDatum', id: d.id, attributes: { value: d.value }, relationships: { field_definition: { data: { type: 'FieldDefinition', id: d.fieldId } }, customizable: { data: { type: 'Person', id: d.personId } } } });
const noteJson = (n) => ({ type: 'Note', id: n.id, attributes: { note: n.text, person_id: Number(n.personId), created_by_id: Number(n.by), display_date: n.display_date, created_at: n.created_at, note_category_id: 326407 } });

let currentAs = ADMIN;
const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(body ? JSON.stringify(body) : ''); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:9999');
  const p = url.pathname;
  let body = '';
  for await (const chunk of req) body += chunk;
  const json = body ? (() => { try { return JSON.parse(body); } catch { return Object.fromEntries(new URLSearchParams(body)); } })() : {};
  console.log(req.method, p + url.search);

  if (p === '/mock/as') { currentAs = url.searchParams.get('id'); return send(res, 200, { as: currentAs }); }
  if (p === '/oauth/authorize') {
    // Pick who signs in with ?as=<personId> on the login link; defaults to the pastor.
    const who = currentAs;
    const r = new URL(url.searchParams.get('redirect_uri'));
    r.searchParams.set('code', 'code-' + who);
    r.searchParams.set('state', url.searchParams.get('state'));
    res.writeHead(302, { Location: r.toString() });
    return res.end();
  }
  if (p === '/oauth/token') {
    const who = json.code ? json.code.replace('code-', '') : json.refresh_token.replace('refresh-', '');
    return send(res, 200, { access_token: 'tok-' + who, refresh_token: 'refresh-' + who, expires_in: 7200 });
  }
  const auth = (req.headers.authorization || '').replace('Bearer tok-', '');
  if (!people.has(auth)) return send(res, 401, { errors: [{ detail: 'bad token' }] });
  const isAdmin = auth === ADMIN;

  if (p === '/people/v2/me') return send(res, 200, { data: personJson(people.get(auth)) });
  if (p === '/people/v2/field_data') {
    const fid = url.searchParams.get('where[field_definition_id]');
    return send(res, 200, { data: data.filter((d) => d.fieldId === fid).map(datumJson), links: {} });
  }
  if (p === '/people/v2/people') {
    const ids = (url.searchParams.get('where[id]') || '').split(',');
    const list = ids.map((id) => people.get(id)).filter(Boolean);
    return send(res, 200, { data: list.map(personJson), included: list.flatMap(includedFor), links: {} });
  }
  if (p === '/people/v2/notes') {
    const since = url.searchParams.get('where[created_at][gte]');
    const list = notes.filter((n) => !since || n.created_at >= since).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return send(res, 200, { data: list.map(noteJson), links: {} });
  }
  let m;
  if ((m = /^\/people\/v2\/people\/(\d+)$/.exec(p))) {
    const pp = people.get(m[1]);
    return pp ? send(res, 200, { data: personJson(pp), included: includedFor(pp) }) : send(res, 404, { errors: [{ detail: 'not found' }] });
  }
  if ((m = /^\/people\/v2\/people\/(\d+)\/notes$/.exec(p))) {
    if (req.method === 'POST') {
      const a = json.data.attributes;
      const n = { id: String(noteSeq++), personId: m[1], by: auth, text: a.note, display_date: a.display_date, created_at: new Date().toISOString() };
      notes.push(n);
      return send(res, 201, { data: noteJson(n) });
    }
    return send(res, 200, { data: notes.filter((n) => n.personId === m[1]).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(noteJson), links: {} });
  }
  if ((m = /^\/people\/v2\/people\/(\d+)\/field_data$/.exec(p))) {
    if (req.method === 'POST') {
      if (!isAdmin) return send(res, 403, { errors: [{ detail: 'forbidden' }] });
      const a = json.data.attributes;
      const d = { id: String(datumSeq++), personId: m[1], fieldId: String(a.field_definition_id), value: a.value };
      data.push(d);
      return send(res, 201, { data: datumJson(d) });
    }
    return send(res, 200, { data: data.filter((d) => d.personId === m[1]).map(datumJson), links: {} });
  }
  if ((m = /^\/people\/v2\/field_data\/(\d+)$/.exec(p))) {
    if (!isAdmin) return send(res, 403, { errors: [{ detail: 'forbidden' }] });
    const i = data.findIndex((d) => d.id === m[1]);
    if (i < 0) return send(res, 404, {});
    if (req.method === 'DELETE') { data.splice(i, 1); return send(res, 204); }
    data[i].value = json.data.attributes.value;
    return send(res, 200, { data: datumJson(data[i]) });
  }
  send(res, 404, { errors: [{ detail: 'no route ' + p }] });
}).listen(9999, () => console.log('mock PCO on :9999'));
