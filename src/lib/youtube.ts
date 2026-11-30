// Is the church channel live on YouTube right now? Free, no API key.
import { site } from '../data/site';

export async function youtubeLive(): Promise<{ live: boolean; videoId?: string; title?: string }> {
  try {
    const res = await fetch(`https://www.youtube.com/channel/${site.youtubeChannelId}/live`, {
      headers: { 'accept-language': 'en', cookie: 'CONSENT=YES+1; SOCS=CAI' },
      signal: AbortSignal.timeout(6000),
    });
    const html = await res.text();
    const videoId = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/)?.[1];
    if (videoId && /"isLiveNow":true/.test(html)) {
      const raw = html.match(/<meta name="title" content="([^"]*)"/)?.[1];
      const title = raw?.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      return { live: true, videoId, title };
    }
  } catch {}
  return { live: false };
}
