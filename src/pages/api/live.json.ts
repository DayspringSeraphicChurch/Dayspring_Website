// Is the church channel live on YouTube right now? Free, no API key:
// youtube.com/channel/ID/live redirects (via canonical link) to the current live video.
// Cached at Vercel's edge for 60 s, so YouTube is asked at most once a minute.
import type { APIRoute } from 'astro';
import { site } from '../../data/site';

export const prerender = false;

export const GET: APIRoute = async () => {
  let body: { live: boolean; videoId?: string; title?: string; checked: string } = { live: false, checked: new Date().toISOString() };
  try {
    const res = await fetch(`https://www.youtube.com/channel/${site.youtubeChannelId}/live`, {
      headers: { 'accept-language': 'en', cookie: 'CONSENT=YES+1; SOCS=CAI' },
      signal: AbortSignal.timeout(6000),
    });
    const html = await res.text();
    const videoId = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/)?.[1];
    const liveNow = /"isLiveNow":true/.test(html);
    if (videoId && liveNow) {
      const title = html.match(/<meta name="title" content="([^"]*)"/)?.[1];
      body = { live: true, videoId, title, checked: body.checked };
    }
  } catch {
    // fall through: not live (the page also falls back to the service times)
  }
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30' },
  });
};
