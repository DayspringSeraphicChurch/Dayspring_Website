// /ics/nmnm.ics (old /ics/travailing-prayer.ics still works) and /ics/services.ics — tap to add the repeating events to any calendar.
import type { APIRoute } from 'astro';
import { ics, prayerRec, serviceRecs, somRecs, visionRec } from '../../lib/ics';

export const prerender = false; // dates are worked out on the day it's opened

const feeds: Record<string, () => string> = {
  'nmnm.ics': () => ics('Dayspring — NMNM (New Morning New Mercy)', [prayerRec()]),
  'travailing-prayer.ics': () => ics('Dayspring — NMNM (New Morning New Mercy)', [prayerRec()]), // old link
  'services.ics': () => ics('Dayspring Seraphic Church', [prayerRec(), ...serviceRecs()]),
  'school-of-ministry.ics': () => ics('Dayspring School of Ministry', somRecs()),
  'praying-the-vision.ics': () => ics('Dayspring — Praying the Vision (9 PM daily)', [visionRec()]),
};

export const GET: APIRoute = ({ params }) => {
  const make = feeds[params.name ?? ''];
  if (!make) return new Response('Not found', { status: 404 });
  return new Response(make(), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="${params.name}"`, 'Cache-Control': 'public, max-age=3600' },
  });
};
