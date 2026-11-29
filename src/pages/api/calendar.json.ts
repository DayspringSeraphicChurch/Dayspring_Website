// Live calendar data from the church's Google Calendar, cached at Vercel's edge.
// GET /api/calendar.json?from=2026-11-01&to=2026-12-31
import type { APIRoute } from 'astro';
import { expandCalendar, loadFeed } from '../../lib/calendar';

export const prerender = false;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;

export const GET: APIRoute = async ({ url }) => {
  const from = url.searchParams.get('from') ?? '';
  const to = url.searchParams.get('to') ?? '';
  if (!ISO.test(from) || !ISO.test(to) || to < from || Date.parse(to) - Date.parse(from) > 400 * DAY) {
    return new Response(JSON.stringify({ error: 'Use ?from=YYYY-MM-DD&to=YYYY-MM-DD (up to 400 days).' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const { ics, source } = await loadFeed();
  const events = expandCalendar(ics, from, to);
  return new Response(JSON.stringify({ source, events }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Fresh for 10 minutes at the edge; serve stale for a day while refreshing.
      'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400',
    },
  });
};
