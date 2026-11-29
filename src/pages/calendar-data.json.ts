// Built at deploy time: a whole-range copy of the calendar, used if /api is unavailable.
import type { APIRoute } from 'astro';
import { expandCalendar, loadFeed } from '../lib/calendar';

export const GET: APIRoute = async () => {
  const y = new Date().getUTCFullYear();
  const { ics, source } = await loadFeed();
  const events = expandCalendar(ics, `${y - 1}-01-01`, `${y + 1}-12-31`);
  return new Response(JSON.stringify({ source: `${source}-build`, builtAt: new Date().toISOString(), events }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
