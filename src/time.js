// Time helpers that work in the church's time zone (Melbourne by default).

const DAY = 86400000;

function parts(date, timeZone) {
  const f = new Intl.DateTimeFormat('en-AU', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return {
    year: +o.year,
    month: +o.month,
    day: +o.day,
    hour: +o.hour,
    minute: +o.minute,
    second: +o.second,
    weekday: o.weekday, // Mon, Tue, ...
  };
}

// Offset of the zone from UTC at a given instant, in ms.
function offsetMs(date, timeZone) {
  const p = parts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// The UTC instant of local midnight for the local calendar day of `date`.
export function localMidnight(date, timeZone) {
  const p = parts(date, timeZone);
  const guess = Date.UTC(p.year, p.month - 1, p.day);
  let t = guess - offsetMs(new Date(guess), timeZone);
  t = guess - offsetMs(new Date(t), timeZone); // settle across DST changes
  return new Date(t);
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Monday 00:00 local time of the week containing `date`.
export function weekStart(date, timeZone) {
  const p = parts(date, timeZone);
  const back = WEEKDAYS.indexOf(p.weekday);
  const midday = new Date(localMidnight(date, timeZone).getTime() + 12 * 3600000 - back * DAY);
  return localMidnight(midday, timeZone);
}

export function localHour(date, timeZone) {
  return parts(date, timeZone).hour;
}

export function localWeekday(date, timeZone) {
  return parts(date, timeZone).weekday;
}

export function daysBetween(a, b) {
  return Math.floor((b.getTime() - a.getTime()) / DAY);
}

export { DAY };
