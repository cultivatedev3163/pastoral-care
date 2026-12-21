// Scheduled jobs for the hub: the Tuesday task reminder and the nightly backup.

import { accessTokenFor } from './auth.js';
import { addDays, fmtDay, leaderList, localDate, openTasksByPerson } from './hub.js';
import { Pco } from './pco.js';
import { queuePush } from './push.js';
import { localHour, localWeekday } from './time.js';

const TABLES = ['events', 'tasks', 'task_assignees', 'date_requests', 'assets', 'minutes', 'minutes_items'];
const KEEP_DAYS = 30;

// Tuesday 9am: each leader hears about open tasks that are overdue or due in the next 7 days.
export async function runTaskReminder(env, cfg, { now = new Date(), force = false, dryRun = false } = {}) {
  if (!env.DB) return { skipped: 'no database' };
  if (!force && !(localWeekday(now, cfg.timezone) === 'Tue' && localHour(now, cfg.timezone) === 9)) {
    return { skipped: 'not Tuesday 9am locally' };
  }
  const today = localDate(now, cfg.timezone);
  const marker = `tasksweekly:${today}`;
  if (!force && (await env.CARE_KV.get(marker))) return { skipped: 'already sent today' };

  const horizon = addDays(today, 7);
  const byPerson = await openTasksByPerson(env, cfg);
  let emails = {};
  const token = await accessTokenFor(env, cfg, cfg.adminPersonId);
  if (token && cfg.resendKey && cfg.emailFrom) {
    const people = await new Pco(cfg, token).peopleByIds(leaderList(cfg).map((l) => l.personId));
    emails = Object.fromEntries(people.map((p) => [p.id, p]));
  }

  const report = [];
  const batch = [];
  for (const l of leaderList(cfg)) {
    const soon = (byPerson[l.personId] || []).filter((t) => t.due && t.due <= horizon);
    if (!soon.length) continue;
    const overdue = soon.filter((t) => t.overdue).length;
    const title = overdue ? `${soon.length} task${soon.length === 1 ? '' : 's'} this week · ${overdue} overdue` : `${soon.length} task${soon.length === 1 ? '' : 's'} due this week`;
    const entry = { leader: l.name, tasks: soon.length, overdue, push: 0, email: false };
    if (!dryRun) entry.push = await queuePush(env, cfg, l.personId, { title, body: soon.slice(0, 3).map((t) => t.title).join(', ') + (soon.length > 3 ? ' and more' : ''), url: '/tasks', tag: 'tasks' });
    const person = emails[l.personId];
    if (person?.email) {
      const lines = soon.map((t) => `- ${t.title} (${t.overdue ? 'overdue, was due ' : 'due '}${fmtDay(t.due)}${t.eventTitle ? ', ' + t.eventTitle : ''})`);
      batch.push({
        from: cfg.emailFrom,
        to: [person.email],
        subject: title,
        text: `Hi ${person.firstName || l.name}, here are your tasks for this week:\n\n${lines.join('\n')}\n\nUpdate them in Church Hub: ${cfg.appUrl}/tasks`,
      });
      entry.email = true;
    }
    report.push(entry);
  }
  if (batch.length && !dryRun) {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
    if (!res.ok) report.push({ emailError: `Resend ${res.status}` });
  }
  if (!dryRun) await env.CARE_KV.put(marker, new Date().toISOString(), { expirationTtl: 3 * 86400 });
  return { sent: report };
}

// Nightly: every hub table as JSON in R2 (backups/YYYY-MM-DD.json). Keeps 30 days.
// Files themselves are already in R2, so only the database is copied.
export async function runBackup(env, cfg, { now = new Date() } = {}) {
  if (!env.DB || !env.FILES) return { skipped: 'no database or file storage' };
  const dump = { app: 'cultivate-church-hub', at: now.toISOString(), tables: {} };
  for (const t of TABLES) dump.tables[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
  const day = localDate(now, cfg.timezone);
  await env.FILES.put(`backups/${day}.json`, JSON.stringify(dump), { httpMetadata: { contentType: 'application/json' } });

  const cutoff = addDays(day, -KEEP_DAYS);
  const listed = await env.FILES.list({ prefix: 'backups/' });
  const old = listed.objects.map((o) => o.key).filter((k) => k.slice(8, 18) < cutoff);
  if (old.length) await env.FILES.delete(old);
  return { saved: `backups/${day}.json`, rows: Object.fromEntries(TABLES.map((t) => [t, dump.tables[t].length])), removed: old.length };
}
