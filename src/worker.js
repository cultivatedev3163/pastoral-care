import { accessTokenFor, claimPair, currentSession, finishLogin, logout, startLogin } from './auth.js';
import { formatNote, loadRoster, overview, shapeContacts, weekSummary, withWeek } from './care.js';
import { getConfig, METHODS, STATUSES, STEP_KEYS } from './config.js';
import { Pco, PcoError } from './pco.js';
import { circlebackHook, HubError, hubApi } from './hub.js';
import { runBackup, runTaskReminder } from './jobs.js';
import { ensureVapid, removeSubscription, saveSubscription, takeQueuedPush } from './push.js';
import { runWeekly, sendTest } from './weekly.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export default {
  async fetch(request, env, ctx) {
    const cfg = getConfig(env);
    const url = new URL(request.url);
    try {
      if (url.pathname === '/auth/login') return await startLogin(request, env, cfg);
      if (url.pathname === '/auth/callback') return await finishLogin(request, env, cfg);
      if (url.pathname.startsWith('/api/')) return await api(request, env, cfg, url);
      return env.ASSETS.fetch(request);
    } catch (e) {
      if (e instanceof HttpError || e instanceof HubError) return json({ error: e.message }, e.status);
      if (e instanceof PcoError) {
        if (e.status === 401) return json({ error: 'Please sign in again.', signin: true }, 401);
        if (e.status === 403)
          return json({ error: "Planning Center says your login can't do that. Ask Daniel to check your People permissions." }, 403);
        return json({ error: e.message }, 502);
      }
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    const cfg = await ensureVapid(env, getConfig(env));
    if (!cfg.appUrl) cfg.appUrl = (await env.CARE_KV.get('origin')) || '';
    const now = new Date(event.scheduledTime);
    if (event.cron === '30 16 * * *') {
      console.log('backup', JSON.stringify(await runBackup(env, cfg, { now })));
      return;
    }
    console.log('weekly', JSON.stringify(await runWeekly(env, cfg, { now })));
    console.log('tasks', JSON.stringify(await runTaskReminder(env, cfg, { now })));
  },
};

async function api(request, env, cfg, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;

  if (path === '/config') {
    return json({ adminName: cfg.adminName, methods: METHODS, statuses: STATUSES, contactDays: cfg.contactDays });
  }

  // Circleback posts finished meetings here; it proves who it is with a signature.
  if (path === '/hooks/circleback' && method === 'POST') return circlebackHook(request, env);

  // State-changing requests must be same-origin JSON (blocks cross-site form posts).
  // File uploads send the raw file instead, so they must carry a matching Origin.
  const isUpload = method === 'POST' && /^\/events\/\d+\/files$/.test(path);
  if (method !== 'GET') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'Bad origin');
    if (isUpload) {
      if (origin !== url.origin) throw new HttpError(403, 'Bad origin');
    } else if (!(request.headers.get('Content-Type') || '').includes('application/json')) throw new HttpError(415, 'JSON only');
  }
  if (path === '/logout' && method === 'POST') return logout(request, env);
  if (path === '/pair' && method === 'POST') return claimPair(request, env);

  const session = await currentSession(request, env);
  if (!session) return json({ error: 'Please sign in.', signin: true }, 401);
  const token = await accessTokenFor(env, cfg, session.personId);
  if (!token) return json({ error: 'Please sign in again.', signin: true }, 401);

  const me = {
    personId: session.personId,
    isAdmin: session.personId === cfg.adminPersonId,
    leaderOption: cfg.leaderByPerson[session.personId] || null,
  };
  const pco = new Pco(cfg, token);
  const body = method === 'GET' || isUpload ? null : await request.json().catch(() => ({}));
  const requireAdmin = () => {
    if (!me.isAdmin) throw new HttpError(403, `Only ${cfg.adminName} can do that.`);
  };

  if (path === '/me' && method === 'GET') {
    await ensureVapid(env, cfg);
    const person = await pco.person(me.personId);
    return json({ ...me, name: person.name, firstName: person.firstName, adminName: cfg.adminName, vapidPublic: cfg.vapidPublic || null });
  }

  if (path === '/week' && method === 'GET') {
    if (!me.leaderOption) return json({ people: [], summary: { due: 0, reached: 0, toGo: 0 }, thanks: [], notLeader: true });
    const people = withWeek(await loadRoster(pco, cfg, { leaderOption: me.leaderOption }), cfg);
    const thanked = await getThanks(env, me.personId);
    const thanks = [];
    for (const p of people) {
      for (const c of p.contacts) {
        if (thanked[c.id]) thanks.push({ noteId: c.id, personName: p.firstName, method: c.method, at: thanked[c.id] });
      }
    }
    thanks.sort((a, b) => new Date(b.at) - new Date(a.at));
    return json({ people: people.map(listShape), summary: weekSummary(people), thanks: thanks.slice(0, 5) });
  }

  if (path === '/people' && method === 'GET') {
    const all = me.isAdmin && url.searchParams.get('all') === '1';
    if (!all && !me.leaderOption) return json({ people: [] });
    const people = withWeek(await loadRoster(pco, cfg, { leaderOption: all ? null : me.leaderOption }), cfg);
    return json({ people: people.map(listShape).sort((a, b) => a.name.localeCompare(b.name)) });
  }

  if (path === '/overview' && method === 'GET') {
    requireAdmin();
    const people = withWeek(await loadRoster(pco, cfg), cfg);
    const data = overview(people, cfg);
    const thankedAll = {};
    for (const l of data.leaders) if (l.personId) Object.assign(thankedAll, await getThanks(env, l.personId));
    data.recent = data.recent.map((r) => ({ ...r, thanked: !!thankedAll[r.id] }));
    return json(data);
  }

  if (path === '/thanks' && method === 'POST') {
    requireAdmin();
    const { noteId, leaderPersonId, on } = body;
    if (!noteId || !leaderPersonId) throw new HttpError(400, 'Missing note');
    const map = await getThanks(env, leaderPersonId);
    if (on === false) delete map[noteId];
    else map[noteId] = new Date().toISOString();
    // Keep the newest 100.
    const trimmed = Object.fromEntries(Object.entries(map).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 100));
    await env.CARE_KV.put(`thanks:${leaderPersonId}`, JSON.stringify(trimmed));
    return json({ ok: true, thanked: on !== false });
  }

  if (path === '/push/subscribe' && method === 'POST') {
    if (!body?.endpoint) throw new HttpError(400, 'Missing subscription');
    await saveSubscription(env, me.personId, body);
    return json({ ok: true });
  }
  if (path === '/push/unsubscribe' && method === 'POST') {
    await removeSubscription(env, me.personId, body?.endpoint || '');
    return json({ ok: true });
  }
  if (path === '/push/summary' && method === 'GET') {
    const queued = await takeQueuedPush(env, me.personId);
    if (queued) return json(queued);
    if (!me.leaderOption) return json({ title: 'Cultivate Church Hub', body: 'Open the app to see this week.' });
    const people = withWeek(await loadRoster(pco, cfg, { leaderOption: me.leaderOption }), cfg);
    const s = weekSummary(people);
    const names = people.filter((p) => p.due && !p.reached).map((p) => p.firstName);
    return json({
      title: s.toGo ? `${s.toGo} ${s.toGo === 1 ? 'person' : 'people'} to reach this week` : 'Everyone reached this week',
      body: s.toGo ? `${names.slice(0, 4).join(', ')}${names.length > 4 ? ' and others' : ''}. Tap to open.` : 'Thank you for caring so well.',
    });
  }

  if (path === '/admin/weekly' && method === 'POST') {
    requireAdmin();
    await ensureVapid(env, cfg);
    if (!cfg.appUrl) cfg.appUrl = url.origin;
    return json(await runWeekly(env, cfg, { force: true, dryRun: body?.send !== true }));
  }

  if (path === '/admin/task-reminder' && method === 'POST') {
    requireAdmin();
    if (!cfg.appUrl) cfg.appUrl = url.origin;
    return json(await runTaskReminder(env, cfg, { force: true, dryRun: body?.send !== true }));
  }

  if (path === '/admin/backup' && method === 'POST') {
    requireAdmin();
    return json(await runBackup(env, cfg));
  }

  if (path === '/admin/test-reminder' && method === 'POST') {
    requireAdmin();
    await ensureVapid(env, cfg);
    if (!cfg.appUrl) cfg.appUrl = url.origin;
    return json(await sendTest(env, cfg, pco, me.personId));
  }

  const hub = await hubApi({ request, env, cfg, me, body, url, path, method, pco });
  if (hub) return hub;

  const m = /^\/person\/(\d+)(?:\/(contact|flag|status|step))?$/.exec(path);
  if (m) {
    const [, personId, action] = m;
    const fields = await pco.fieldDataForPerson(personId);
    const fieldVal = (fid) => fields.find((f) => f.fieldId === cfg.fields[fid]);
    const leader = fieldVal('leader')?.value || null;
    if (!leader || (!me.isAdmin && leader !== me.leaderOption)) throw new HttpError(404, 'This person is not in your care.');

    if (!action && method === 'GET') {
      const [person, notes] = await Promise.all([pco.person(personId), pco.notesForPerson(personId, cfg.noteCategoryId)]);
      const contacts = shapeContacts(notes, cfg);
      const isTrue = (fid) => ['true', 'yes', '1', 't'].includes(String(fieldVal(fid)?.value ?? '').toLowerCase());
      const [p] = withWeek([{ ...person, leader, status: fieldVal('status')?.value || null, contacts }], cfg);
      return json({
        ...listShape(p),
        email: person.email,
        steps: Object.fromEntries(STEP_KEYS.map((k) => [k, isTrue(k)])),
        flagged: isTrue('flag'),
        contacts,
        leaderName: leader,
        canEdit: me.isAdmin,
      });
    }

    if (action === 'contact' && method === 'POST') {
      if (!METHODS[body.method]) throw new HttpError(400, 'Choose how you connected.');
      const note = String(body.note || '').slice(0, 4000);
      const date = body.date ? new Date(body.date) : new Date();
      if (isNaN(date) || date > new Date(Date.now() + 86400000)) throw new HttpError(400, 'Pick a valid date.');
      const created = await pco.createNote(personId, cfg.noteCategoryId, formatNote({ method: body.method, noAnswer: !!body.noAnswer, note }), date.toISOString());
      if (body.flag) await setFlag(env, cfg, pco, personId, fieldVal('flag')?.id, true);
      return json({ ok: true, noteId: created.id });
    }

    if (action === 'flag' && method === 'POST') {
      const on = !!body.flagged;
      if (!on && !me.isAdmin) throw new HttpError(403, `Only ${cfg.adminName} can clear a flag.`);
      await setFlag(env, cfg, pco, personId, fieldVal('flag')?.id, on);
      return json({ ok: true, flagged: on });
    }

    if (action === 'status' && method === 'POST') {
      requireAdmin();
      if (body.status && !STATUSES.includes(body.status)) throw new HttpError(400, 'Unknown status');
      await pco.setField(personId, cfg.fields.status, body.status || null, fieldVal('status')?.id);
      return json({ ok: true, status: body.status || null });
    }

    if (action === 'step' && method === 'POST') {
      requireAdmin();
      if (!STEP_KEYS.includes(body.key)) throw new HttpError(400, 'Unknown step');
      await pco.setField(personId, cfg.fields[body.key], body.done ? 'true' : null, fieldVal(body.key)?.id);
      return json({ ok: true });
    }
  }

  throw new HttpError(404, 'Not found');
}

// Leaders may not have permission to edit custom fields in Planning Center.
// Raising a flag is allowed for every leader, so if their own login is refused,
// the app raises it with the pastor's stored login instead.
async function setFlag(env, cfg, pco, personId, datumId, on) {
  const value = on ? 'true' : null;
  try {
    await pco.setField(personId, cfg.fields.flag, value, datumId);
  } catch (e) {
    if (!(e instanceof PcoError && e.status === 403)) throw e;
    const adminToken = await accessTokenFor(env, cfg, cfg.adminPersonId);
    if (!adminToken) throw e;
    await new Pco(cfg, adminToken).setField(personId, cfg.fields.flag, value, datumId);
  }
}

async function getThanks(env, leaderPersonId) {
  return JSON.parse((await env.CARE_KV.get(`thanks:${leaderPersonId}`)) || '{}');
}

function listShape(p) {
  return {
    id: p.id,
    name: p.name,
    firstName: p.firstName,
    lastName: p.lastName,
    avatar: p.avatar,
    phone: p.phone,
    phoneE164: p.phoneE164,
    email: p.email,
    leader: p.leader,
    status: p.status,
    steps: p.steps,
    flagged: p.flagged,
    due: p.due,
    reached: p.reached,
    isNew: p.isNew,
    lastContact: p.lastContact,
    daysSinceContact: p.daysSinceContact,
  };
}
