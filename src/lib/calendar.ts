// Reads the church's public Google Calendar (iCal feed) and expands recurring events.
// Lagos is UTC+1 all year (no daylight saving), so local times are a fixed offset.
import ICAL from 'ical.js';
import snapshot from '../data/calendar-snapshot.ics?raw';

export const CALENDAR_ID = 'dayspringingseraphs@gmail.com';
export const FEED_URL = `https://calendar.google.com/calendar/ical/${encodeURIComponent(CALENDAR_ID)}/public/basic.ics`;
/** "Add this calendar" link the church shared. */
export const GOOGLE_ADD_URL = 'https://calendar.google.com/calendar/u/0?cid=ZGF5c3ByaW5naW5nc2VyYXBoc0BnbWFpbC5jb20';
/** For Apple Calendar / Outlook: subscribe to the iCal feed. */
export const WEBCAL_URL = FEED_URL.replace(/^https:/, 'webcal:');

export interface CalEvent {
  id: string;
  title: string;
  /** "YYYY-MM-DD" for all-day, "YYYY-MM-DDTHH:mm" (Lagos time) otherwise. */
  start: string;
  /** Exclusive end, same format as start. */
  end: string;
  allDay: boolean;
  description?: string;
}

const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

function toLocal(t: ICAL.Time): string {
  if (t.isDate) return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
  return new Date(t.toJSDate().getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 16);
}

const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Parse an iCal feed and return every occurrence overlapping [from, to] (YYYY-MM-DD, inclusive). */
export function expandCalendar(ics: string, from: string, to: string): CalEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  root.getAllSubcomponents('vtimezone').forEach((tz) => ICAL.TimezoneService.register(tz));

  const vevents = root.getAllSubcomponents('vevent');
  const exceptions = vevents.filter((v) => v.hasProperty('recurrence-id'));
  const masters = vevents.filter((v) => !v.hasProperty('recurrence-id'));

  const fromKey = from;
  const toKey = `${to}T23:59`;
  const out: CalEvent[] = [];

  for (const vevent of masters) {
    const ev = new ICAL.Event(vevent);
    if ((vevent.getFirstPropertyValue('status') as string | null)?.toUpperCase() === 'CANCELLED') continue;
    for (const ex of exceptions) {
      if (ex.getFirstPropertyValue('uid') === ev.uid) ev.relateException(ex);
    }
    const title = (ev.summary || 'Untitled').trim();
    const description = ev.description ? decode(ev.description).trim() : undefined;

    const push = (s: ICAL.Time, e: ICAL.Time, item: ICAL.Event) => {
      const start = toLocal(s);
      let end = toLocal(e);
      if (end <= start) end = start;
      // Overlap test against the requested window.
      if (end < fromKey || start > toKey) return;
      out.push({
        id: `${ev.uid}-${start}`,
        title: (item.summary || title).trim(),
        start,
        end,
        allDay: s.isDate,
        description: item.description ? decode(item.description).trim() : description,
      });
    };

    if (ev.isRecurring()) {
      const it = ev.iterator();
      let next: ICAL.Time | null;
      let guard = 0;
      let sawFirst = false;
      const firstKey = toLocal(ev.startDate);
      while ((next = it.next()) && guard++ < 2000) {
        const d = ev.getOccurrenceDetails(next);
        if (toLocal(d.startDate) === firstKey) sawFirst = true;
        if (toLocal(d.startDate) > toKey) break;
        push(d.startDate, d.endDate, d.item);
      }
      // RFC 5545: DTSTART is always the first instance, even if it doesn't match the rule.
      if (!sawFirst) push(ev.startDate, ev.endDate ?? ev.startDate, ev);
    } else {
      push(ev.startDate, ev.endDate ?? ev.startDate, ev);
    }
  }

  return out.sort((a, b) => a.start.localeCompare(b.start) || Number(b.allDay) - Number(a.allDay));
}

/** Live feed first; the bundled snapshot keeps the page working if Google is unreachable. */
export async function loadFeed(): Promise<{ ics: string; source: 'live' | 'snapshot' }> {
  try {
    const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const text = await res.text();
      if (text.includes('BEGIN:VCALENDAR')) return { ics: text, source: 'live' };
    }
  } catch {
    /* fall through to snapshot */
  }
  return { ics: snapshot, source: 'snapshot' };
}
