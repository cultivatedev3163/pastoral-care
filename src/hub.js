// Tasks, events, files and meeting minutes (Cloudflare D1 + R2).
// Pastoral care stays in Planning Center; this is the hub's own data.

import { queuePush } from './push.js';

export const TASK_STATUSES = ['todo', 'doing', 'done'];
const MAX_FILE = 25 * 1024 * 1024;

export class HubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export function localDate(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function addDays(ymd, n) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const isYmd = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00Z'));
const clean = (s, max = 200) => String(s ?? '').trim().slice(0, max);
const nowIso = () => new Date().toISOString();

// Leaders the hub knows: from LEADERS in wrangler.toml ("Ps Daniel" -> person id).
export function leaderList(cfg) {
  return Object.entries(cfg.leaders)
    .filter(([, id]) => id)
    .map(([name, id]) => ({ personId: String(id), name }));
}
function leaderName(cfg, personId) {
  return cfg.leaderByPerson[String(personId)] || 'Someone';
}

// ---------- tasks ----------

async function loadTasks(env, cfg, where = '', params = []) {
  const { results } = await env.DB.prepare(
    `SELECT t.*, e.title AS event_title, e.date AS event_date,
            (SELECT group_concat(person_id) FROM task_assignees a WHERE a.task_id = t.id) AS assignee_ids
     FROM tasks t LEFT JOIN events e ON e.id = t.event_id ${where}
     ORDER BY (t.status = 'done'), t.due IS NULL, t.due, t.id`,
  ).bind(...params).all();
  if (!results.length) return [];
  const ids = results.map((r) => r.id);
  const { results: reqs } = await env.DB.prepare(
    `SELECT * FROM date_requests WHERE state = 'pending' AND task_id IN (${ids.map(() => '?').join(',')})`,
  ).bind(...ids).all();
  const today = localDate(new Date(), cfg.timezone);
  return results.map((r) => shapeTask(cfg, r, reqs.find((q) => q.task_id === r.id), today));
}

function shapeTask(cfg, r, req, today) {
  const assignees = String(r.assignee_ids || '').split(',').filter(Boolean).map((id) => ({ personId: id, name: leaderName(cfg, id) }));
  return {
    id: r.id,
    title: r.title,
    details: r.details || '',
    due: r.due,
    status: r.status,
    shared: !!r.shared,
    eventId: r.event_id,
    eventTitle: r.event_title || null,
    eventDate: r.event_date || null,
    assignees,
    overdue: r.status !== 'done' && !!r.due && r.due < today,
    createdBy: r.created_by,
    createdAt: r.created_at,
    completedAt: r.completed_at,
    request: req ? { id: req.id, newDate: req.new_date, oldDate: req.old_date, reason: req.reason, by: leaderName(cfg, req.person_id), personId: req.person_id, at: req.created_at } : null,
  };
}

async function getTask(env, cfg, id) {
  const [t] = await loadTasks(env, cfg, 'WHERE t.id = ?', [Number(id)]);
  if (!t) throw new HubError(404, 'That task is no longer there.');
  return t;
}

async function createTasks(env, cfg, me, { title, details, due, assignees, eventId, shared, minutesItemId }) {
  title = clean(title);
  if (!title) throw new HubError(400, 'Give the task a name.');
  if (due && !isYmd(due)) throw new HubError(400, 'Pick a valid due date.');
  const valid = new Set(leaderList(cfg).map((l) => l.personId));
  const people = [...new Set((assignees || []).map(String))].filter((id) => valid.has(id));
  if (!people.length) throw new HubError(400, 'Choose who the task is for.');
  if (eventId) {
    const ev = await env.DB.prepare('SELECT id FROM events WHERE id = ?').bind(Number(eventId)).first();
    if (!ev) throw new HubError(400, 'That event is no longer there.');
  }
  // A shared task is one task with one status. Otherwise each person gets their own copy.
  const groups = shared && people.length > 1 ? [people] : people.map((p) => [p]);
  const ids = [];
  const at = nowIso();
  for (const group of groups) {
    const row = await env.DB.prepare(
      `INSERT INTO tasks (title, details, due, status, shared, event_id, minutes_item_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?) RETURNING id`,
    ).bind(title, clean(details, 4000) || null, due || null, group.length > 1 ? 1 : 0, eventId ? Number(eventId) : null, minutesItemId || null, me.personId, at, at).first();
    await env.DB.batch(group.map((p) => env.DB.prepare('INSERT INTO task_assignees (task_id, person_id) VALUES (?, ?)').bind(row.id, p)));
    ids.push(row.id);
  }
  return ids;
}

function canTouchTask(me, task) {
  return me.isAdmin || task.assignees.some((a) => a.personId === me.personId);
}

// ---------- events ----------

async function loadEvents(env, cfg, { upcomingOnly = false } = {}) {
  const today = localDate(new Date(), cfg.timezone);
  const { results } = await env.DB.prepare(
    `SELECT e.*,
       (SELECT count(*) FROM tasks t WHERE t.event_id = e.id) AS task_count,
       (SELECT count(*) FROM tasks t WHERE t.event_id = e.id AND t.status = 'done') AS done_count,
       (SELECT count(*) FROM tasks t WHERE t.event_id = e.id AND t.status != 'done' AND t.due < ?) AS overdue_count
     FROM events e ${upcomingOnly ? 'WHERE e.date >= ?' : ''} ORDER BY e.date, e.time`,
  ).bind(...(upcomingOnly ? [today, today] : [today])).all();
  return results.map((e) => shapeEvent(e, today));
}

function shapeEvent(e, today) {
  return {
    id: e.id,
    title: e.title,
    date: e.date,
    time: e.time,
    location: e.location || '',
    notes: e.notes || '',
    notesBy: e.notes_by,
    notesAt: e.notes_at,
    past: e.date < today,
    taskCount: e.task_count ?? 0,
    doneCount: e.done_count ?? 0,
    overdueCount: e.overdue_count ?? 0,
  };
}

// ---------- minutes ----------

function shapeMinutes(m, items = []) {
  return {
    id: m.id,
    title: m.title,
    startedAt: m.started_at,
    durationMin: m.duration_min,
    notes: m.notes || '',
    attendees: JSON.parse(m.attendees || '[]'),
    tags: JSON.parse(m.tags || '[]'),
    itemCount: m.item_count ?? items.length,
    items: items.map((i) => ({
      id: i.id,
      title: i.title,
      description: i.description || '',
      assigneeName: i.assignee_name,
      assigneeEmail: i.assignee_email,
      taskId: i.task_id,
    })),
  };
}

async function hmacHex(secret, body) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, body);
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Circleback posts each finished meeting here, signed with HMAC-SHA256 (hex) in X-Signature.
export async function circlebackHook(request, env) {
  const secret = env.CIRCLEBACK_SECRET;
  if (!secret) return json({ error: 'Minutes are not connected yet.' }, 503);
  if (!env.DB) return json({ error: 'Database not ready' }, 503);
  const raw = await request.arrayBuffer();
  if (raw.byteLength > 5 * 1024 * 1024) return json({ error: 'Too large' }, 413);
  const expected = await hmacHex(secret, raw);
  const given = (request.headers.get('X-Signature') || '').trim().toLowerCase().replace(/^sha256=/, '');
  if (!safeEqual(expected, given)) return json({ error: 'Bad signature' }, 401);

  let m;
  try {
    m = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  if (!m || m.id == null) return json({ error: 'Missing meeting id' }, 400);
  const sourceId = String(m.id);
  const attendees = (Array.isArray(m.attendees) ? m.attendees : []).slice(0, 50).map((a) => ({ name: clean(a?.name, 100) || null, email: clean(a?.email, 200) || null }));
  const startedAt = m.createdAt && !isNaN(new Date(m.createdAt)) ? new Date(m.createdAt).toISOString() : nowIso();
  const row = await env.DB.prepare(
    `INSERT INTO minutes (source, source_id, title, started_at, duration_min, notes, attendees, tags, created_at)
     VALUES ('circleback', ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (source, source_id) DO UPDATE SET title = excluded.title, started_at = excluded.started_at,
       duration_min = excluded.duration_min, notes = excluded.notes, attendees = excluded.attendees, tags = excluded.tags
     RETURNING id`,
  ).bind(
    sourceId,
    clean(m.name, 200) || 'Meeting',
    startedAt,
    Number.isFinite(m.duration) ? Math.round(m.duration / 60) : null,
    clean(m.notes, 100000),
    JSON.stringify(attendees),
    JSON.stringify((Array.isArray(m.tags) ? m.tags : []).slice(0, 20).map((t) => clean(t, 60))),
    nowIso(),
  ).first();

  // Update items in place (ids stay the same, so links to tasks survive a resend).
  const items = Array.isArray(m.actionItems) ? m.actionItems.slice(0, 100) : [];
  const { results: existing } = await env.DB.prepare('SELECT * FROM minutes_items WHERE minutes_id = ?').bind(row.id).all();
  const bySource = new Map(existing.filter((i) => i.source_item_id).map((i) => [i.source_item_id, i]));
  const seen = new Set();
  const stmts = [];
  for (const it of items) {
    const sid = it?.id != null ? String(it.id) : null;
    const title = clean(it?.title, 300);
    if (!title) continue;
    const vals = [title, clean(it?.description, 2000) || null, clean(it?.assignee?.name, 100) || null, clean(it?.assignee?.email, 200) || null];
    const prev = sid && bySource.get(sid);
    if (prev) {
      seen.add(prev.id);
      stmts.push(env.DB.prepare('UPDATE minutes_items SET title = ?, description = ?, assignee_name = ?, assignee_email = ? WHERE id = ?').bind(...vals, prev.id));
    } else {
      stmts.push(env.DB.prepare('INSERT INTO minutes_items (minutes_id, source_item_id, title, description, assignee_name, assignee_email) VALUES (?, ?, ?, ?, ?, ?)').bind(row.id, sid, ...vals));
    }
  }
  for (const i of existing) if (!seen.has(i.id) && !i.task_id) stmts.push(env.DB.prepare('DELETE FROM minutes_items WHERE id = ?').bind(i.id));
  if (!stmts.length) return json({ ok: true, id: row.id });
  await env.DB.batch(stmts);
  return json({ ok: true, id: row.id });
}

// ---------- push + email helpers ----------

async function sendEmail(cfg, to, subject, text) {
  if (!cfg.resendKey || !cfg.emailFrom || !to) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: cfg.emailFrom, to: [to], subject, text }),
  });
  return res.ok;
}

// ---------- routes ----------

// Returns a Response for hub routes, or null if the path isn't one of them.
export async function hubApi({ request, env, cfg, me, body, url, path, method, pco }) {
  const isHubPath = /^\/(hub|tasks|requests|team|events|assets|files|minutes|leaders)(\/|$)/.test(path);
  if (!isHubPath) return null;
  if (!me.isAdmin && !me.leaderOption) throw new HubError(403, 'The hub is for leaders.');
  if (!env.DB) throw new HubError(503, 'Tasks and events are still being set up.');
  const requireAdmin = () => {
    if (!me.isAdmin) throw new HubError(403, `Only ${cfg.adminName} can do that.`);
  };
  const today = localDate(new Date(), cfg.timezone);
  let m;

  if (path === '/leaders' && method === 'GET') return json({ leaders: leaderList(cfg) });

  if (path === '/hub/summary' && method === 'GET') {
    const mine = await loadTasks(env, cfg, 'WHERE t.id IN (SELECT task_id FROM task_assignees WHERE person_id = ?)', [me.personId]);
    const open = mine.filter((t) => t.status !== 'done');
    const tomorrow = addDays(today, 1);
    const events = await loadEvents(env, cfg, { upcomingOnly: true });
    let approvals = 0;
    if (me.isAdmin) approvals = (await env.DB.prepare("SELECT count(*) AS n FROM date_requests WHERE state = 'pending'").first()).n;
    return json({
      tasks: {
        open: open.length,
        overdue: open.filter((t) => t.overdue).length,
        dueToday: open.filter((t) => t.due === today).length,
        dueTomorrow: open.filter((t) => t.due === tomorrow).length,
      },
      events: { upcoming: events.length, next: events[0] ? { id: events[0].id, title: events[0].title, date: events[0].date } : null },
      approvals,
      today,
    });
  }

  // Tasks list: mine (default), all (admin)
  if (path === '/tasks' && method === 'GET') {
    const scope = url.searchParams.get('scope');
    const tasks = scope === 'all' && me.isAdmin
      ? await loadTasks(env, cfg)
      : await loadTasks(env, cfg, 'WHERE t.id IN (SELECT task_id FROM task_assignees WHERE person_id = ?)', [me.personId]);
    return json({ tasks, today });
  }

  if (path === '/tasks' && method === 'POST') {
    requireAdmin();
    const ids = await createTasks(env, cfg, me, body);
    for (const pid of new Set((body.assignees || []).map(String))) {
      if (pid === me.personId) continue;
      await queuePush(env, cfg, pid, { title: 'New task from ' + cfg.adminName, body: clean(body.title) + (body.due ? ` · due ${fmtDay(body.due)}` : ''), url: '/tasks' });
    }
    return json({ ok: true, ids });
  }

  if ((m = /^\/tasks\/(\d+)$/.exec(path))) {
    const task = await getTask(env, cfg, m[1]);
    if (!canTouchTask(me, task)) throw new HubError(404, 'That task is not on your list.');
    if (method === 'GET') return json({ task, canEdit: me.isAdmin, isMine: task.assignees.some((a) => a.personId === me.personId) });
    if (method === 'PATCH') {
      requireAdmin();
      const sets = [];
      const vals = [];
      if ('title' in body) {
        const t = clean(body.title);
        if (!t) throw new HubError(400, 'Give the task a name.');
        sets.push('title = ?'), vals.push(t);
      }
      if ('details' in body) sets.push('details = ?'), vals.push(clean(body.details, 4000) || null);
      if ('due' in body) {
        if (body.due && !isYmd(body.due)) throw new HubError(400, 'Pick a valid due date.');
        sets.push('due = ?'), vals.push(body.due || null);
      }
      if ('eventId' in body) sets.push('event_id = ?'), vals.push(body.eventId ? Number(body.eventId) : null);
      if (sets.length) await env.DB.prepare(`UPDATE tasks SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).bind(...vals, nowIso(), task.id).run();
      return json({ ok: true, task: await getTask(env, cfg, task.id) });
    }
    if (method === 'DELETE') {
      requireAdmin();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM task_assignees WHERE task_id = ?').bind(task.id),
        env.DB.prepare('DELETE FROM date_requests WHERE task_id = ?').bind(task.id),
        env.DB.prepare('UPDATE minutes_items SET task_id = NULL WHERE task_id = ?').bind(task.id),
        env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(task.id),
      ]);
      return json({ ok: true });
    }
  }

  if ((m = /^\/tasks\/(\d+)\/(status|propose|nudge)$/.exec(path)) && method === 'POST') {
    const task = await getTask(env, cfg, m[1]);
    if (!canTouchTask(me, task)) throw new HubError(404, 'That task is not on your list.');
    const action = m[2];

    if (action === 'status') {
      if (!TASK_STATUSES.includes(body.status)) throw new HubError(400, 'Unknown status');
      await env.DB.prepare('UPDATE tasks SET status = ?, updated_at = ?, completed_at = ? WHERE id = ?')
        .bind(body.status, nowIso(), body.status === 'done' ? nowIso() : null, task.id).run();
      return json({ ok: true, task: await getTask(env, cfg, task.id) });
    }

    if (action === 'propose') {
      if (!isYmd(body.date)) throw new HubError(400, 'Pick the new date.');
      if (body.date < today) throw new HubError(400, 'Pick a date from today on.');
      const reason = clean(body.reason, 1000);
      if (!reason) throw new HubError(400, `Add a short reason for ${cfg.adminName}.`);
      await env.DB.batch([
        env.DB.prepare("UPDATE date_requests SET state = 'declined', decided_at = ? WHERE task_id = ? AND state = 'pending'").bind(nowIso(), task.id),
        env.DB.prepare('INSERT INTO date_requests (task_id, person_id, old_date, new_date, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(task.id, me.personId, task.due, body.date, reason, nowIso()),
      ]);
      if (!me.isAdmin) {
        await queuePush(env, cfg, cfg.adminPersonId, {
          title: `${leaderName(cfg, me.personId)} asks to move a date`,
          body: `${task.title}: ${task.due ? fmtDay(task.due) + ' → ' : ''}${fmtDay(body.date)}`,
          url: '/tasks/team',
        });
      }
      return json({ ok: true, task: await getTask(env, cfg, task.id) });
    }

    if (action === 'nudge') {
      requireAdmin();
      const message = clean(body.message, 500);
      if (!message) throw new HubError(400, 'Write a short message.');
      const result = { push: 0, email: [] };
      for (const a of task.assignees) {
        if (a.personId === me.personId) continue;
        result.push += await queuePush(env, cfg, a.personId, { title: `A nudge from ${cfg.adminName}`, body: message, url: `/tasks/${task.id}` });
        if (body.email) {
          const person = await pco.person(a.personId).catch(() => null);
          const ok = await sendEmail(cfg, person?.email, `A nudge about “${task.title}”`, `${message}\n\nOpen the hub: ${cfg.appUrl || url.origin}/tasks/${task.id}`);
          result.email.push({ name: a.name, sent: ok });
        }
      }
      await env.CARE_KV.put(`nudged:${task.id}`, nowIso(), { expirationTtl: 30 * 86400 });
      return json({ ok: true, ...result, emailReady: !!(cfg.resendKey && cfg.emailFrom) });
    }
  }

  if ((m = /^\/requests\/(\d+)$/.exec(path)) && method === 'POST') {
    requireAdmin();
    const req = await env.DB.prepare('SELECT * FROM date_requests WHERE id = ?').bind(Number(m[1])).first();
    if (!req || req.state !== 'pending') throw new HubError(404, 'That request has already been answered.');
    const approve = !!body.approve;
    const stmts = [env.DB.prepare('UPDATE date_requests SET state = ?, decided_at = ? WHERE id = ?').bind(approve ? 'approved' : 'declined', nowIso(), req.id)];
    if (approve) stmts.push(env.DB.prepare('UPDATE tasks SET due = ?, updated_at = ? WHERE id = ?').bind(req.new_date, nowIso(), req.task_id));
    await env.DB.batch(stmts);
    const task = await getTask(env, cfg, req.task_id);
    if (req.person_id !== me.personId) {
      await queuePush(env, cfg, req.person_id, {
        title: approve ? 'New date approved' : 'Date change declined',
        body: approve ? `${task.title} is now due ${fmtDay(req.new_date)}.` : `${task.title} stays due ${fmtDay(task.due)}.`,
        url: `/tasks/${task.id}`,
      });
    }
    return json({ ok: true, task });
  }

  if (path === '/team' && method === 'GET') {
    requireAdmin();
    const tasks = await loadTasks(env, cfg);
    const monthStart = today.slice(0, 8) + '01';
    const leaders = leaderList(cfg).map((l) => {
      const mine = tasks.filter((t) => t.assignees.some((a) => a.personId === l.personId));
      return {
        ...l,
        done: mine.filter((t) => t.status === 'done').length,
        doing: mine.filter((t) => t.status === 'doing').length,
        todo: mine.filter((t) => t.status === 'todo').length,
        overdue: mine.filter((t) => t.overdue).length,
      };
    });
    const nudged = {};
    for (const t of tasks.filter((t) => t.overdue)) nudged[t.id] = await env.CARE_KV.get(`nudged:${t.id}`);
    return json({
      stats: {
        open: tasks.filter((t) => t.status !== 'done').length,
        doing: tasks.filter((t) => t.status === 'doing').length,
        doneThisMonth: tasks.filter((t) => t.status === 'done' && (t.completedAt || '').slice(0, 10) >= monthStart).length,
        overdue: tasks.filter((t) => t.overdue).length,
      },
      leaders,
      requests: tasks.filter((t) => t.request),
      overdue: tasks.filter((t) => t.overdue).map((t) => ({ ...t, nudgedAt: nudged[t.id] })),
      today,
    });
  }

  // ----- events -----
  if (path === '/events' && method === 'GET') {
    const events = await loadEvents(env, cfg);
    return json({ upcoming: events.filter((e) => !e.past), past: events.filter((e) => e.past).reverse().slice(0, 20), today });
  }

  if (path === '/events' && method === 'POST') {
    requireAdmin();
    const title = clean(body.title);
    if (!title) throw new HubError(400, 'Give the event a name.');
    if (!isYmd(body.date)) throw new HubError(400, 'Pick the event date.');
    const time = /^\d{2}:\d{2}$/.test(body.time || '') ? body.time : null;
    const row = await env.DB.prepare(
      'INSERT INTO events (title, date, time, location, notes, notes_by, notes_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
    ).bind(title, body.date, time, clean(body.location) || null, clean(body.notes, 8000) || null, body.notes ? me.personId : null, body.notes ? nowIso() : null, me.personId, nowIso()).first();
    return json({ ok: true, id: row.id });
  }

  if ((m = /^\/events\/(\d+)$/.exec(path))) {
    const e = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(Number(m[1])).first();
    if (!e) throw new HubError(404, 'That event is no longer there.');
    if (method === 'GET') {
      const [tasks, { results: assets }] = await Promise.all([
        loadTasks(env, cfg, 'WHERE t.event_id = ?', [e.id]),
        env.DB.prepare('SELECT * FROM assets WHERE event_id = ? ORDER BY created_at DESC').bind(e.id).all(),
      ]);
      const ev = shapeEvent({ ...e, task_count: tasks.length, done_count: tasks.filter((t) => t.status === 'done').length }, today);
      return json({
        event: { ...ev, notesByName: e.notes_by ? leaderName(cfg, e.notes_by) : null },
        tasks,
        assets: assets.map((a) => ({
          id: a.id, name: a.name, kind: a.kind, url: a.kind === 'link' ? a.url : `/api/files/${a.id}`,
          contentType: a.content_type, size: a.size, addedBy: leaderName(cfg, a.added_by), createdAt: a.created_at,
          canDelete: me.isAdmin || a.added_by === me.personId,
        })),
        canEdit: me.isAdmin,
      });
    }
    if (method === 'PATCH') {
      requireAdmin();
      const sets = [];
      const vals = [];
      if ('title' in body) {
        const t = clean(body.title);
        if (!t) throw new HubError(400, 'Give the event a name.');
        sets.push('title = ?'), vals.push(t);
      }
      if ('date' in body) {
        if (!isYmd(body.date)) throw new HubError(400, 'Pick the event date.');
        sets.push('date = ?'), vals.push(body.date);
      }
      if ('time' in body) sets.push('time = ?'), vals.push(/^\d{2}:\d{2}$/.test(body.time || '') ? body.time : null);
      if ('location' in body) sets.push('location = ?'), vals.push(clean(body.location) || null);
      if ('notes' in body) sets.push('notes = ?, notes_by = ?, notes_at = ?'), vals.push(clean(body.notes, 8000) || null, me.personId, nowIso());
      if (sets.length) await env.DB.prepare(`UPDATE events SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, e.id).run();
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      requireAdmin();
      const { results: files } = await env.DB.prepare("SELECT file_key FROM assets WHERE event_id = ? AND kind = 'file'").bind(e.id).all();
      for (const f of files) if (env.FILES && f.file_key) await env.FILES.delete(f.file_key);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM assets WHERE event_id = ?').bind(e.id),
        env.DB.prepare('UPDATE tasks SET event_id = NULL WHERE event_id = ?').bind(e.id),
        env.DB.prepare('DELETE FROM events WHERE id = ?').bind(e.id),
      ]);
      return json({ ok: true });
    }
  }

  // Add a link (JSON) or upload a file (raw body) to an event. Any leader can.
  if ((m = /^\/events\/(\d+)\/(links|files)$/.exec(path)) && method === 'POST') {
    const e = await env.DB.prepare('SELECT id FROM events WHERE id = ?').bind(Number(m[1])).first();
    if (!e) throw new HubError(404, 'That event is no longer there.');
    if (m[2] === 'links') {
      let link;
      try {
        link = new URL(String(body.url || '').trim());
      } catch {
        throw new HubError(400, 'Paste a full link, starting with https://');
      }
      if (!['https:', 'http:'].includes(link.protocol)) throw new HubError(400, 'Paste a full link, starting with https://');
      const name = clean(body.name) || link.hostname;
      await env.DB.prepare("INSERT INTO assets (event_id, name, kind, url, added_by, created_at) VALUES (?, ?, 'link', ?, ?, ?)")
        .bind(e.id, name, link.toString(), me.personId, nowIso()).run();
      return json({ ok: true });
    }
    if (!env.FILES) throw new HubError(503, 'File storage is still being set up. You can add a link for now.');
    const size = Number(request.headers.get('Content-Length') || 0);
    if (size > MAX_FILE) throw new HubError(413, 'Files can be up to 25 MB.');
    const name = clean(decodeURIComponent(request.headers.get('X-File-Name') || 'file'), 150) || 'file';
    const type = (request.headers.get('Content-Type') || 'application/octet-stream').slice(0, 100);
    const data = await request.arrayBuffer();
    if (!data.byteLength) throw new HubError(400, 'That file is empty.');
    if (data.byteLength > MAX_FILE) throw new HubError(413, 'Files can be up to 25 MB.');
    const key = `events/${e.id}/${crypto.randomUUID()}`;
    await env.FILES.put(key, data, { httpMetadata: { contentType: type } });
    await env.DB.prepare("INSERT INTO assets (event_id, name, kind, file_key, content_type, size, added_by, created_at) VALUES (?, ?, 'file', ?, ?, ?, ?, ?)")
      .bind(e.id, name, key, type, data.byteLength, me.personId, nowIso()).run();
    return json({ ok: true });
  }

  if ((m = /^\/files\/(\d+)$/.exec(path)) && method === 'GET') {
    const a = await env.DB.prepare("SELECT * FROM assets WHERE id = ? AND kind = 'file'").bind(Number(m[1])).first();
    if (!a || !env.FILES) throw new HubError(404, 'File not found');
    const obj = await env.FILES.get(a.file_key);
    if (!obj) throw new HubError(404, 'File not found');
    const safeName = a.name.replace(/["\\\r\n]/g, '');
    const inline = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(a.content_type || '');
    return new Response(obj.body, {
      headers: {
        'Content-Type': inline ? a.content_type : 'application/octet-stream',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(a.name)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  }

  if ((m = /^\/assets\/(\d+)$/.exec(path)) && method === 'DELETE') {
    const a = await env.DB.prepare('SELECT * FROM assets WHERE id = ?').bind(Number(m[1])).first();
    if (!a) throw new HubError(404, 'Already removed');
    if (!me.isAdmin && a.added_by !== me.personId) throw new HubError(403, `Only ${cfg.adminName} or the person who added it can remove it.`);
    if (a.file_key && env.FILES) await env.FILES.delete(a.file_key);
    await env.DB.prepare('DELETE FROM assets WHERE id = ?').bind(a.id).run();
    return json({ ok: true });
  }

  // ----- minutes -----
  if (path === '/minutes' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT m.id, m.title, m.started_at, m.duration_min, m.attendees, m.tags, substr(m.notes, 1, 400) AS notes,
              (SELECT count(*) FROM minutes_items i WHERE i.minutes_id = m.id) AS item_count
       FROM minutes m ORDER BY m.started_at DESC LIMIT 100`,
    ).all();
    return json({ minutes: results.map((r) => shapeMinutes(r)), connected: !!env.CIRCLEBACK_SECRET });
  }

  if ((m = /^\/minutes\/(\d+)$/.exec(path)) && method === 'GET') {
    const row = await env.DB.prepare('SELECT * FROM minutes WHERE id = ?').bind(Number(m[1])).first();
    if (!row) throw new HubError(404, 'Those minutes are no longer there.');
    const { results: items } = await env.DB.prepare('SELECT * FROM minutes_items WHERE minutes_id = ? ORDER BY id').bind(row.id).all();
    return json({ minutes: shapeMinutes(row, items), canMakeTasks: me.isAdmin, leaders: leaderList(cfg) });
  }

  if ((m = /^\/minutes\/(\d+)\/items\/(\d+)\/task$/.exec(path)) && method === 'POST') {
    requireAdmin();
    const item = await env.DB.prepare('SELECT * FROM minutes_items WHERE id = ? AND minutes_id = ?').bind(Number(m[2]), Number(m[1])).first();
    if (!item) throw new HubError(404, 'That action item is no longer there.');
    if (item.task_id) return json({ ok: true, taskId: item.task_id });
    const [id] = await createTasks(env, cfg, me, {
      title: body.title || item.title,
      details: item.description,
      due: body.due || null,
      assignees: body.assignees,
      eventId: body.eventId,
      shared: true,
      minutesItemId: item.id,
    });
    await env.DB.prepare('UPDATE minutes_items SET task_id = ? WHERE id = ?').bind(id, item.id).run();
    for (const pid of body.assignees || []) {
      if (String(pid) !== me.personId) await queuePush(env, cfg, String(pid), { title: 'New task from ' + cfg.adminName, body: clean(body.title || item.title), url: `/tasks/${id}` });
    }
    return json({ ok: true, taskId: id });
  }

  throw new HubError(404, 'Not found');
}

export function fmtDay(ymd) {
  if (!ymd) return '';
  const d = new Date(ymd + 'T00:00:00Z');
  return d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
}

// Used by the Tuesday reminder.
export async function openTasksByPerson(env, cfg) {
  const tasks = await loadTasks(env, cfg, "WHERE t.status != 'done'");
  const out = {};
  for (const t of tasks) for (const a of t.assignees) (out[a.personId] ||= []).push(t);
  return out;
}

export { loadTasks };
