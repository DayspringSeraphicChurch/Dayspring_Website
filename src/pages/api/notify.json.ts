// Tell everyone we're live: browser/phone notifications + a post in our Telegram group(s).
//
//  • Automatic: a free scheduler (cron-job.org) calls  GET /api/notify.json?key=CRON_SECRET
//    every 2 minutes. It checks YouTube (video) and Seraphmedia (audio) and sends once per
//    stream — and only one alert per service even when both go live together.
//  • Seraphmedia tells /api/seraphmedia the moment a broadcast starts, and the alert goes out from there.
//    This check is the backup (Seraphmedia sends each notice once), and the only one that sees YouTube.
//  • The Telegram bot also triggers it the moment a live voice/video chat starts in the group.
//  • Manual: the "Notify everyone" button on /Jay-of-clay-09/live-chat/ (POST, signed in as media team).
import type { APIRoute } from 'astro';
import { db, isAdmin, json, sameSecret } from '../../lib/server';
import { youtubeLive } from '../../lib/youtube';
import { seraphLive } from '../../lib/seraph';
import { sendLive, sendAudioLive, sentRecently, resumedWithin, audioMessage, siteUrl, ONE_ALERT_PER, SAME_STREAM } from '../../lib/notify';
import { env } from '../../lib/env';
import { dailyRun } from '../../lib/followup';
import { importReplays, replayRetention } from '../../lib/replays';
import { releaseHeldAnnouncements } from '../../lib/announce';
import { recordStage } from '../../lib/stageLog';
import { recordPeak, fileOnlineAttendance } from '../../lib/livepeak';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  if (!sameSecret(url.searchParams.get('key'), env('CRON_SECRET'))) return json({ error: 'Not allowed' }, 401);
  const [video, audio] = await Promise.all([youtubeLive(), seraphLive()]);
  // Keep live chat tidy: messages older than 30 days are deleted (viewers only ever see the current stream's).
  await db()?.from('chat_messages').delete().lt('created_at', new Date(Date.now() - 30 * 864e5).toISOString());
  // Follow-up: once a day after 7 AM, send each person's due tasks on Telegram (and the Monday report).
  const sbf = db();
  if (sbf) await dailyRun(sbf, siteUrl(url.origin)).catch(() => null);
  // Seraphmedia replays → audio library "Live replays" (cheap RSS read; new ones only).
  if (sbf) await importReplays(sbf, siteUrl(url.origin)).catch(() => null);
  if (sbf) await replayRetention(sbf, siteUrl(url.origin)).catch(() => null);
  if (sbf) await releaseHeldAnnouncements(sbf, siteUrl(url.origin)).catch(() => null);
  const same = (video.live || audio.live) ? await resumedWithin(SAME_STREAM) : false;
  // Online attendance: keep this stream's peak (Seraphmedia listeners + live-page visitors).
  if (sbf && (video.live || audio.live)) await recordPeak(sbf, audio.listeners, audio.title).catch(() => null);
  if (sbf && audio.live) await recordStage(sbf).catch(() => null);
  if (sbf) await fileOnlineAttendance(sbf).catch(() => null);
  if (same) return json({ sent: false, reason: 'Back after a short break — same service, no new alert.', video: video.live, audio: audio.live });
  if (video.live && video.videoId) {
    if (await sentRecently(ONE_ALERT_PER)) return json({ sent: false, reason: 'An alert already went out for this service.', video: true, audio: audio.live });
    return json(await sendLive({ origin: url.origin, key: video.videoId, title: 'We’re live now!', body: video.title ? `${video.title} — join us on the Dayspring website.` : 'Join us on the Dayspring website.' }));
  }
  if (audio.live) {
    if (await sentRecently(ONE_ALERT_PER)) return json({ sent: false, reason: 'An alert already went out for this service.', audio: true });
    return json(await sendAudioLive(url.origin, audio.title));
  }
  return json({ sent: false, reason: 'Not live.', link: `${siteUrl(url.origin)}/live/` });
};

export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request, 'live'))) return json({ error: 'Please sign in with an account that can do this.' }, 401);
  const body = await request.json().catch(() => ({}));
  const [video, audio] = await Promise.all([youtubeLive(), seraphLive()]);
  const message = typeof body.message === 'string' && body.message.trim() ? body.message.trim().slice(0, 180) : '';
  const audioOnly = !video.live && audio.live;
  const a = await audioMessage(audio.title);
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
