// GET /api/live.json → { live, videoId?, title? }. Cached at Vercel's edge for 60 s.
import type { APIRoute } from 'astro';
import { youtubeLive } from '../../lib/youtube';

export const prerender = false;

export const GET: APIRoute = async () =>
  new Response(JSON.stringify({ ...(await youtubeLive()), checked: new Date().toISOString() }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30' },
  });
