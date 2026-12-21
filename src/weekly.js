// The Monday 5pm nudge. Cloudflare cron runs in UTC, so two schedules are set
// (06:00 and 07:00 UTC Monday) and only the one that lands on 5pm in Melbourne sends.

import { accessTokenFor } from './auth.js';
import { loadRoster, withWeek, weekSummary } from './care.js';
import { Pco } from './pco.js';
import { pushToPerson } from './push.js';
import { localHour, localWeekday, weekStart } from './time.js';

export async function runWeekly(env, cfg, { force = false, now = new Date(), dryRun = false } = {}) {
  if (!force && !(localWeekday(now, cfg.timezone) === 'Mon' && localHour(now, cfg.timezone) === 17)) {
    return { skipped: 'not Monday 5pm locally' };
  }
  const weekKey = `weekly:${weekStart(now, cfg.timezone).toISOString()}`;
  if (!force && (await env.CARE_KV.get(weekKey))) return { skipped: 'already sent this week' };

  const token = await accessTokenFor(env, cfg, cfg.adminPersonId);
  if (!token) return { error: `${cfg.adminName} needs to sign in to the app once so the Monday reminder can run.` };
  const pco = new Pco(cfg, token);

  const people = withWeek(await loadRoster(pco, cfg, { now }), cfg, now);
  const leaderIds = Object.values(cfg.leaders).filter(Boolean).map(String);
  const leaderPeople = await pco.peopleByIds(leaderIds);
  const leaderById = new Map(leaderPeople.map((p) => [p.id, p]));

  const emails = [];
  const report = [];
  for (const [option, pid] of Object.entries(cfg.leaders)) {
    if (!pid) continue;
    const mine = people.filter((p) => p.leader === option);
    const due = mine.filter((p) => p.due).sort(byPriority);
    const leader = leaderById.get(String(pid));
    const entry = { leader: option, due: due.length, email: false, push: 0 };
    if (due.length) {
      if (leader?.email && cfg.resendKey && cfg.emailFrom) {
        emails.push(buildEmail(cfg, leader, due));
        entry.email = true;
      }
      if (!dryRun) entry.push = await pushToPerson(env, cfg, String(pid));
    }
    report.push(entry);
  }

  if (emails.length && !dryRun) {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(emails),
    });
    if (!res.ok) report.push({ emailError: `Resend ${res.status}: ${(await res.text()).slice(0, 200)}` });
  }
  if (!dryRun) await env.CARE_KV.put(weekKey, new Date().toISOString(), { expirationTtl: 14 * 86400 });
  return { sent: report, preview: dryRun ? emails : undefined, total: weekSummary(people) };
}

function byPriority(a, b) {
  const rank = (p) => ({ urgent: 0, 'needs care': 1 })[String(p.status || '').toLowerCase()] ?? (p.isNew ? 2 : 3);
  return rank(a) - rank(b) || (b.daysSinceContact ?? 999) - (a.daysSinceContact ?? 999);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function lastLine(p) {
  if (!p.lastContact) return 'Not contacted yet';
  const d = new Date(p.lastContact.date).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  return `Last contact ${d}`;
}

export function buildEmail(cfg, leader, due) {
  const url = cfg.appUrl || '';
  const first = leader.firstName || 'there';
  const rows = due
    .map((p) => {
      const tag = p.status === 'Urgent' || p.status === 'Needs Care' ? ` · <strong style="color:${p.status === 'Urgent' ? '#c0392b' : '#1a66a8'}">${esc(p.status)}</strong>` : '';
      return `<tr><td style="padding:12px 0;border-bottom:1px solid #d5dde5"><div style="font-size:16px;color:#1f2a33">${esc(p.name)}</div><div style="font-size:13px;color:#55606b">${esc(lastLine(p))}${tag}</div></td></tr>`;
    })
    .join('');
  const html = `<!doctype html><html><body style="margin:0;background:#e7ecf1;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#55606b;font-weight:600">Cultivate Church Hub · this week</div>
<h1 style="font-weight:400;font-size:28px;margin:8px 0 4px;color:#1f2a33">Hi ${esc(first)}, here's who to reach this week</h1>
<p style="color:#55606b;font-size:15px;margin:0 0 16px">${due.length} ${due.length === 1 ? 'person' : 'people'} in your care would love to hear from you.</p>
<table style="width:100%;border-collapse:collapse">${rows}</table>
${url ? `<p style="margin:24px 0"><a href="${esc(url)}" style="display:inline-block;background:#1a66a8;color:#fff;text-decoration:none;padding:14px 22px;border-radius:14px;font-weight:600">Open Church Hub</a></p>` : ''}
<p style="color:#55606b;font-size:12px">Thank you for caring for our church family. Please keep this email private.</p>
</div></body></html>`;
  const text = `Hi ${first}, here's who to reach this week:\n\n${due.map((p) => `- ${p.name} (${lastLine(p)}${p.status ? ', ' + p.status : ''})`).join("\n")}\n\nOpen Church Hub: ${url}`;
  return { from: cfg.emailFrom, to: [leader.email], subject: `${due.length} ${due.length === 1 ? 'person' : 'people'} to reach this week`, html, text };
}

// Sends the Monday email and push to one person only (the pastor), to check the setup.
export async function sendTest(env, cfg, pco, personId) {
  const people = withWeek(await loadRoster(pco, cfg), cfg);
  const option = cfg.leaderByPerson[personId];
  const due = people.filter((p) => p.leader === option && p.due).sort(byPriority);
  const me = await pco.person(personId);
  const result = { email: null, push: await pushToPerson(env, cfg, personId), due: due.length };
  if (!cfg.resendKey || !cfg.emailFrom) result.email = 'Email is not set up yet (needs RESEND_API_KEY and EMAIL_FROM).';
  else if (!me.email) result.email = 'No email address on your Planning Center profile.';
  else {
    const msg = buildEmail(cfg, me, due.length ? due : []);
    msg.subject = '[Test] ' + msg.subject;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(msg),
    });
    result.email = res.ok ? `Sent to ${me.email}` : `Resend ${res.status}: ${(await res.text()).slice(0, 200)}`;
  }
  return result;
}
