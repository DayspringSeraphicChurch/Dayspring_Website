// /ics/travailing-prayer.ics and /ics/services.ics — tap to add the repeating events to any calendar.
import type { APIRoute } from 'astro';
import { ics, prayerRec, serviceRecs } from '../../lib/ics';

export const prerender = false; // dates are worked out on the day it's opened

const feeds: Record<string, () => string> = {
  'travailing-prayer.ics': () => ics('Dayspring — Travailing Prayer', [prayerRec()]),
  'services.ics': () => ics('Dayspring Seraphic Church', [prayerRec(), ...serviceRecs()]),
};

export const GET: APIRoute = ({ params }) => {
  const make = feeds[params.name ?? ''];
  if (!make) return new Response('Not found', { status: 404 });
  return new Response(make(), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="${params.name}"`, 'Cache-Control': 'public, max-age=3600' },
  });
};
