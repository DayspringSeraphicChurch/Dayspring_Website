import { services, site } from '../data/site';

type Service = (typeof services)[number];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Current day/minute in Lagos, regardless of the visitor's own time zone. */
export function lagosNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: site.timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    day: WEEKDAYS.indexOf(get('weekday')),
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

/** Today's date in Lagos as YYYY-MM-DD. */
export function lagosToday(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: site.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const toMinutes =(hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** The service happening right now (start → start + duration), if any. */
export function liveService(date = new Date()): Service | undefined {
  const now = lagosNow(date);
  return services.find((s) => {
    const start = toMinutes(s.start);
    // Open the live window 15 minutes early so pre-service worship is caught.
    return s.day === now.day && now.minutes >= start - 15 && now.minutes < start + s.durationMins;
  });
}

/** The next service to start (could be later today or later this week). */
export function nextService(date = new Date()): Service {
  const now = lagosNow(date);
  const nowAbs = now.day * 1440 + now.minutes;
  const week = 7 * 1440;
  return [...services].sort((a, b) => {
    const da = (a.day * 1440 + toMinutes(a.start) - nowAbs + week) % week;
    const db = (b.day * 1440 + toMinutes(b.start) - nowAbs + week) % week;
    return da - db;
  })[0];
}

/** Today's service that has not finished yet, if any. */
export function todaysService(date = new Date()): Service | undefined {
  const now = lagosNow(date);
  return services.find((s) => s.day === now.day && now.minutes < toMinutes(s.start) + s.durationMins);
}
