// GET /api/live.json → { live, videoId?, title?, audio: { live, listeners? } }. Cached at Vercel's edge for 60 s.
import type { APIRoute } from 'astro';
import { youtubeLive } from '../../lib/youtube';
import { seraphLive } from '../../lib/seraph';

export const prerender = false;

export const GET: APIRoute = async () => {
  const [video, audio] = await Promise.all([youtubeLive(), seraphLive()]);
  return new Response(JSON.stringify({ ...video, audio, checked: new Date().toISOString() }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30' },
  });
};
