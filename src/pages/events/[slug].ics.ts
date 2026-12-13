import type { APIRoute, GetStaticPaths } from 'astro';
import { events, type ChurchEvent } from '../../data/events';
import { site, branches } from '../../data/site';

export const prerender = true; // calendar files only change when the events list changes
export const getStaticPaths: GetStaticPaths = () => events.map((e) => ({ params: { slug: e.slug }, props: { event: e } }));

const compact = (iso: string) => iso.replaceAll('-', '');
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export const GET: APIRoute = ({ props }) => {
  const e = props.event as ChurchEvent;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const vevents = e.dates.map((d, i) =>
    [
      'BEGIN:VEVENT',
      `UID:${e.slug}-${i}@dayspringseraphicchurch.org`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(d.start)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(d.end ?? d.start))}`,
      `SUMMARY:${esc(d.label ? `${d.label} — ${site.name}` : `${e.title} — ${site.name}`)}`,
      `LOCATION:${esc(branches[0].address)}`,
      `URL:${site.url}/events/`,
      'END:VEVENT',
    ].join('\r\n')
  );
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dayspring Seraphic Church//Events//EN', 'CALSCALE:GREGORIAN', ...vevents, 'END:VCALENDAR', ''].join('\r\n');
  return new Response(body, {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="${e.slug}.ics"` },
  });
};
