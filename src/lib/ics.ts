// Repeating calendar events (.ics + Google Calendar links) for the daily prayer and weekly services.
import { services, dailyPrayer, branches } from '../data/site';
import { som } from '../data/learn';
import { vision } from '../data/vision';
import { siteUrl } from './notify';

const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const pad = (n: number) => String(n).padStart(2, '0');

type Rec = { uid: string; title: string; desc: string; days: number[]; start: string; mins: number; path: string; location: string; from?: string };

/** First date (YYYYMMDD) on or after today that falls on one of `days`. */
function firstDate(days: number[], from?: string) {
  const d = from && Date.parse(from) > Date.now() ? new Date(from + 'T12:00:00Z') : new Date();
  for (let i = 0; i < 7; i++) {
    if (days.includes(d.getUTCDay())) break;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}
const at = (date: string, hhmm: string, plus = 0) => {
  const [h, m] = hhmm.split(':').map(Number);
  const t = h * 60 + m + plus;
  return `${date}T${pad(Math.floor(t / 60) % 24)}${pad(t % 60)}00`;
};
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export function prayerRec(): Rec {
  return {
    uid: 'travailing-prayer@dayspringseraphicchurch.org',
    title: `${dailyPrayer.name} — ${dailyPrayer.tagline}`,
    desc: `Live audio prayer, ${dailyPrayer.when}. Join on the website: ${siteUrl()}/live/#audio`,
    days: dailyPrayer.days,
    start: dailyPrayer.start,
    mins: 30,
    path: '/live/#audio',
    location: `${siteUrl()}/live/#audio`,
  };
}
export function visionRec(): Rec {
  return {
    uid: 'praying-the-vision@dayspringseraphicchurch.org',
    title: 'Praying the Vision into Reality — Vision 2030',
    desc: `${vision.network.name}: a daily convergence of prayer for Vision 2030. Tonight's prayer focus: ${siteUrl()}/vision-2030/#pray · WhatsApp group: ${vision.network.whatsapp}`,
    days: [0, 1, 2, 3, 4, 5, 6],
    start: vision.network.start,
    mins: vision.network.mins,
    path: '/vision-2030/#pray',
    location: vision.network.whatsapp,
  };
}
export function serviceRecs(): Rec[] {
  return services.map((s) => ({
    uid: `${s.id}@dayspringseraphicchurch.org`,
    title: `${s.name} — Dayspring Seraphic Church`,
    desc: `${'note' in s && s.note ? s.note + '. ' : ''}In person at ${branches[0].name}, or live on the website: ${siteUrl()}/live/`,
    days: [s.day],
    start: s.start,
    mins: s.durationMins,
    path: '/live/',
    location: branches[0].address,
  }));
}

export function somRecs(): Rec[] {
  return som.classes.map((c) => ({
    uid: `som-${c.label.toLowerCase()}@dayspringseraphicchurch.org`,
    title: `${som.name} — ${c.label} class`,
    desc: `${som.name}, ${c.label}s ${c.time}. Lessons and notes: ${siteUrl()}/learn/portal/`,
    days: [c.day],
    start: c.start,
    mins: c.mins,
    path: '/learn/portal/',
    location: som.study.physical.where,
    from: som.startDate,
  }));
}

export function ics(name: string, recs: Rec[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dayspring Seraphic Church//Website//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Africa/Lagos',
    'BEGIN:VTIMEZONE', 'TZID:Africa/Lagos', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0100', 'TZNAME:WAT', 'END:STANDARD', 'END:VTIMEZONE',
  ];
  for (const r of recs) {
    const date = firstDate(r.days, r.from);
    lines.push(
      'BEGIN:VEVENT', `UID:${r.uid}`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Africa/Lagos:${at(date, r.start)}`, `DTEND;TZID=Africa/Lagos:${at(date, r.start, r.mins)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((d) => DAY[d]).join(',')}`,
      `SUMMARY:${esc(r.title)}`, `DESCRIPTION:${esc(r.desc)}`, `LOCATION:${esc(r.location)}`, `URL:${siteUrl()}${r.path}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(r.title)}`, 'TRIGGER:-PT5M', 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  // Lines over 75 bytes must be folded.
  return lines.map((l) => (l.length > 74 ? l.match(/.{1,73}/g)!.join('\r\n ') : l)).join('\r\n') + '\r\n';
}

export function googleLink(r: Rec) {
  const date = firstDate(r.days, r.from);
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: r.title,
    dates: `${at(date, r.start)}/${at(date, r.start, r.mins)}`,
    ctz: 'Africa/Lagos',
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((d) => DAY[d]).join(',')}`,
    details: r.desc,
    location: r.location,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
