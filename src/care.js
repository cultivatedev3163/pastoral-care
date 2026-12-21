// Works out who is in care, who is due this week, and leader activity,
// from Planning Center custom fields and Pastoral Care notes.

import { METHODS, STEP_KEYS } from './config.js';
import { weekStart, DAY } from './time.js';

const LABEL_TO_METHOD = Object.fromEntries(Object.entries(METHODS).map(([k, v]) => [v.toLowerCase(), k]));

// Contact notes are written so they read naturally in Planning Center:
//   Contact: Phone call
//   Contact: Phone call (no answer)
// followed by a blank line and the leader's note.
export function formatNote({ method, noAnswer, note }) {
  const head = `Contact: ${METHODS[method]}${noAnswer ? ' (no answer)' : ''}`;
  const body = (note || '').trim();
  return body ? `${head}\n\n${body}` : head;
}

export function parseNote(text) {
  const m = /^Contact:\s*([^\n(]+?)\s*(\(no answer\))?\s*(?:\n|$)/i.exec(text || '');
  if (!m) return { method: 'other', noAnswer: false, body: (text || '').trim() };
  return {
    method: LABEL_TO_METHOD[m[1].trim().toLowerCase()] || 'other',
    noAnswer: !!m[2],
    body: text.slice(m[0].length).trim(),
  };
}

const TRUE = new Set(['true', 'yes', '1', 't']);

// Fetches everything the app needs in a handful of requests.
// leaderOption: only people assigned to that leader (null = everyone in care).
export async function loadRoster(pco, cfg, { leaderOption = null, sinceDays = 150, now = new Date() } = {}) {
  const f = cfg.fields;
  const fieldIds = [f.leader, f.status, f.faith, f.baptised, f.group, f.serving, f.flag];
  const [leaderVals, statusVals, ...rest] = await Promise.all(fieldIds.map((id) => pco.fieldValues(id)));
  const [faithVals, baptisedVals, groupVals, servingVals, flagVals] = rest;

  const assigned = leaderVals.filter((v) => v.value && (!leaderOption || v.value === leaderOption));
  const ids = [...new Set(assigned.map((v) => v.personId))];
  if (!ids.length) return [];

  const since = new Date(now.getTime() - sinceDays * DAY).toISOString();
  const [people, notes] = await Promise.all([
    pco.peopleByIds(ids),
    pco.notesInCategory(cfg.noteCategoryId, since),
  ]);

  const index = (vals) => new Map(vals.map((v) => [v.personId, v]));
  const leaderBy = index(assigned);
  const statusBy = index(statusVals);
  const stepBy = { faith: index(faithVals), baptised: index(baptisedVals), group: index(groupVals), serving: index(servingVals) };
  const flagBy = index(flagVals);

  const notesBy = new Map();
  for (const n of notes) {
    if (!notesBy.has(n.personId)) notesBy.set(n.personId, []);
    notesBy.get(n.personId).push(n);
  }

  return people.map((p) => {
    const steps = {};
    const datumIds = { status: statusBy.get(p.id)?.id || null, flag: flagBy.get(p.id)?.id || null };
    for (const k of STEP_KEYS) {
      const v = stepBy[k].get(p.id);
      steps[k] = !!v && TRUE.has(String(v.value).toLowerCase());
      datumIds[k] = v?.id || null;
    }
    const flagged = !!flagBy.get(p.id) && TRUE.has(String(flagBy.get(p.id).value).toLowerCase());
    return {
      ...p,
      leader: leaderBy.get(p.id)?.value || null,
      status: statusBy.get(p.id)?.value || null,
      steps,
      flagged,
      datumIds,
      contacts: shapeContacts(notesBy.get(p.id) || [], cfg),
    };
  });
}

export function shapeContacts(notes, cfg) {
  return notes
    .map((n) => {
      const parsed = parseNote(n.text);
      return {
        id: n.id,
        date: n.date,
        loggedAt: n.createdAt || n.date,
        method: parsed.method,
        noAnswer: parsed.noAnswer,
        note: parsed.body,
        byPersonId: n.createdById,
        byName: cfg.leaderByPerson[n.createdById] || null,
      };
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

const NEEDS = new Set(['needs care', 'urgent']);

// Adds this week's due/reached flags to each person.
// Someone is due if they have no successful contact since the start of last week
// (for a 2-week rhythm), or if their status is Needs care or Urgent.
export function withWeek(roster, cfg, now = new Date()) {
  const start = weekStart(now, cfg.timezone);
  const dueBefore = new Date(start.getTime() - Math.max(0, cfg.contactDays - 7) * DAY);
  return roster.map((p) => {
    // A contact belongs to this week if it was logged this week, even when the
    // leader dated it a few days earlier. That keeps the weekly list steady.
    const isThisWeek = (c) => new Date(c.loggedAt || c.date) >= start || new Date(c.date) >= start;
    const before = p.contacts.filter((c) => !isThisWeek(c));
    const thisWeek = p.contacts.filter(isThisWeek);
    const lastSuccess = before.find((c) => !c.noAnswer) || null;
    const last = p.contacts.find((c) => !c.noAnswer) || null;
    const needs = NEEDS.has(String(p.status || '').toLowerCase());
    const due = needs || !lastSuccess || new Date(lastSuccess.date) < dueBefore;
    return {
      ...p,
      due,
      reached: thisWeek.length > 0,
      isNew: p.contacts.length === 0,
      lastContact: last ? { date: last.date, method: last.method } : null,
      daysSinceContact: last ? Math.floor((now - new Date(last.date)) / DAY) : null,
    };
  });
}

export function weekSummary(people) {
  const due = people.filter((p) => p.due);
  const reached = due.filter((p) => p.reached);
  return { due: due.length, reached: reached.length, toGo: due.length - reached.length };
}

// For Daniel: one row per leader, plus the people needing attention.
export function overview(people, cfg, now = new Date()) {
  const start = weekStart(now, cfg.timezone);
  const leaders = Object.keys(cfg.leaders).map((option) => {
    const mine = people.filter((p) => p.leader === option);
    const s = weekSummary(mine);
    const methods = {};
    let lastLogged = null;
    let contactsThisWeek = 0;
    for (const p of mine) {
      for (const c of p.contacts) {
        if (!lastLogged || new Date(c.date) > new Date(lastLogged)) lastLogged = c.date;
        if (new Date(c.loggedAt || c.date) >= start || new Date(c.date) >= start) {
          contactsThisWeek++;
          methods[c.method] = (methods[c.method] || 0) + 1;
        }
      }
    }
    return {
      option,
      personId: cfg.leaders[option] ? String(cfg.leaders[option]) : null,
      isAdmin: String(cfg.leaders[option]) === cfg.adminPersonId,
      people: mine.length,
      ...s,
      contactsThisWeek,
      methods,
      lastLogged,
      needsCare: mine.filter((p) => NEEDS.has(String(p.status || '').toLowerCase())).length,
    };
  });

  const attention = people
    .map((p) => {
      let reason = null;
      let rank = 9;
      const st = String(p.status || '').toLowerCase();
      if (st === 'urgent') [reason, rank] = ['Urgent', 0];
      else if (p.flagged) [reason, rank] = ['Flagged by ' + (p.leader || 'leader'), 1];
      else if (st === 'needs care') [reason, rank] = ['Needs care', 2];
      else if (p.daysSinceContact !== null && p.daysSinceContact >= 42)
        [reason, rank] = [`Not reached in ${Math.floor(p.daysSinceContact / 7)} weeks`, 3];
      else if (p.isNew) [reason, rank] = ['New, no contact yet', 4];
      return reason ? { id: p.id, name: p.name, leader: p.leader, status: p.status, flagged: p.flagged, reason, rank } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  const all = weekSummary(people);
  const recent = [];
  for (const p of people) {
    for (const c of p.contacts) {
      if (now - new Date(c.date) <= 14 * DAY) recent.push({ ...c, personId: p.id, personName: p.name, leader: p.leader });
    }
  }
  recent.sort((a, b) => new Date(b.date) - new Date(a.date));

  return {
    totals: {
      people: people.length,
      ...all,
      contactsThisWeek: leaders.reduce((n, l) => n + l.contactsThisWeek, 0),
      needsCare: people.filter((p) => String(p.status || '').toLowerCase() === 'needs care').length,
      urgent: people.filter((p) => String(p.status || '').toLowerCase() === 'urgent').length,
    },
    leaders,
    attention,
    recent: recent.slice(0, 30),
  };
}
