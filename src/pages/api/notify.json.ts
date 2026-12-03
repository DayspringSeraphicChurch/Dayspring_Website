// Tell everyone we're live: browser/phone notifications + a post in our Telegram group(s).
//
//  • Automatic: a free scheduler (cron-job.org) calls  GET /api/notify.json?key=CRON_SECRET
//    every 2 minutes. It checks YouTube (video) and Seraphmedia (audio) and sends once per
//    stream — and only one alert per service even when both go live together.
//  • The Telegram bot also triggers it the moment a live voice/video chat starts in the group.
//  • Manual: the "Notify everyone" button on /live/admin/ (POST, signed in as media team).
import type { APIRoute } from 'astro';
import { isAdmin, json, sameSecret } from '../../lib/server';
import { youtubeLive } from '../../lib/youtube';
import { seraphLive } from '../../lib/seraph';
import { sendLive, sentRecently, lagosClock, audioMessage, siteUrl } from '../../lib/notify';
import { env } from '../../lib/env';

export const prerender = false;
const ONE_ALERT_PER = 90; // minutes

export const GET: APIRoute = async ({ url }) => {
  if (!sameSecret(url.searchParams.get('key'), env('CRON_SECRET'))) return json({ error: 'Not allowed' }, 401);
  const [video, audio] = await Promise.all([youtubeLive(), seraphLive()]);
  if (video.live && video.videoId) {
    if (await sentRecently(ONE_ALERT_PER)) return json({ sent: false, reason: 'An alert already went out for this service.', video: true, audio: audio.live });
    return json(await sendLive({ origin: url.origin, key: video.videoId, title: 'We’re live now!', body: video.title ? `${video.title} — join us on the Dayspring website.` : 'Join us on the Dayspring website.' }));
  }
  if (audio.live) {
    if (await sentRecently(ONE_ALERT_PER)) return json({ sent: false, reason: 'An alert already went out for this service.', audio: true });
    const { date, hour } = lagosClock();
    return json(await sendLive({ origin: url.origin, key: `audio-${date}-${hour}`, ...(await audioMessage()), path: '/live/#audio' }));
  }
  return json({ sent: false, reason: 'Not live.', link: `${siteUrl(url.origin)}/live/` });
};

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'live'))) return json({ error: 'Please sign in with an account that can do this.' }, 401);
  const body = await request.json().catch(() => ({}));
  const [video, audio] = await Promise.all([youtubeLive(), seraphLive()]);
  const message = typeof body.message === 'string' && body.message.trim() ? body.message.trim().slice(0, 180) : '';
  const audioOnly = !video.live && audio.live;
  const a = await audioMessage();
  return json(
    await sendLive({
      origin: new URL(request.url).origin,
      key: video.videoId ?? `manual-${new Date().toISOString().slice(0, 16)}`,
      title: video.live ? 'We’re live now!' : audioOnly ? a.title : 'Dayspring Live',
      body: message || (video.title ? `${video.title} — join us on the Dayspring website.` : audioOnly ? a.body : 'Join us on the Dayspring website.'),
      path: audioOnly ? '/live/#audio' : '/live/',
      force: true,
    }),
  );
};
