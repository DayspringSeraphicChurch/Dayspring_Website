// Send "we're live" to everyone: phone/browser notifications + a post in our Telegram group(s).
// Used by the scheduler (/api/notify.json), the media-team button and the Telegram bot.
import webpush from 'web-push';
import { db, telegram } from './server';
import { env } from './env';
import { site } from '../data/site';
import { plannedService } from './replays';

/**
 * The address of THIS website, for links in alerts and bot replies. Never the old site:
 * 1. PUBLIC_SITE_URL if set; 2. Vercel's production address (becomes the church domain once it's
 * moved here); 3. the address the request came in on.
 */
export function siteUrl(origin?: string) {
  const prod = env('VERCEL_PROJECT_PRODUCTION_URL');
  const own = env('PUBLIC_SITE_URL') || (prod ? `https://${prod}` : '') || origin || site.url;
  return own.replace(/\/$/, '');
}

/**
 * Seraphmedia sometimes drops for a few minutes mid-service. Every check that finds us live records
 * the time here; if the last time we were seen live is within `minutes`, a "we're live" now is just
 * the same service coming back, so no new alert goes out.
 */
export async function resumedWithin(minutes: number, mark = true) {
  const sb = db();
  if (!sb) return false;
  const { data } = await sb.from('live_seen').select('seen_at, started_at').eq('id', 'stream').maybeSingle();
  const same = !!data?.seen_at && Date.now() - new Date(data.seen_at).getTime() < minutes * 60_000;
  if (mark) {
    const now = new Date().toISOString();
    // started_at marks a new stream; live chat shows viewers only that stream's messages (chat_cutoff()).
    await sb.from('live_seen').upsert({ id: 'stream', seen_at: now, started_at: same ? (data?.started_at ?? now) : now });
  }
  return same;
}

// One alert per service, however it was noticed.
export const ONE_ALERT_PER = 90; // minutes
/** A break shorter than this is the same service coming back: no new alert. (20 min + one check.) */
export const SAME_STREAM = 22; // minutes

/** True when any automatic "we're live" went out in the last `minutes` (so people get one alert per service). */
export async function sentRecently(minutes: number) {
  const sb = db();
  if (!sb) return false;
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { data } = await sb.from('notify_log').select('key').gte('sent_at', since).limit(1);
  return !!data?.length;
}

export async function sendLive(opts: { key: string; title: string; body: string; path?: string; force?: boolean; origin?: string }) {
  const sb = db();
  if (!sb) return { error: 'Supabase is not set up yet.' };
  const path = opts.path ?? '/live/';
  const link = `${siteUrl(opts.origin)}${path}`;

  // Claim the key first. The database lets only one insert through, so Seraphmedia's own notice and the
  // 2-minute check arriving together can't both send.
  const claim = { key: opts.key, pushed: 0, sent_at: new Date().toISOString() };
  if (opts.force) await sb.from('notify_log').upsert(claim);
  else {
    const { error } = await sb.from('notify_log').insert(claim);
    if (error?.code === '23505') return { sent: false, reason: 'Already sent for this stream.' };
  }

  let pushed = 0;
  let removed = 0;
  const pub = env('PUBLIC_VAPID_PUBLIC_KEY');
  const priv = env('VAPID_PRIVATE_KEY');
  if (pub && priv) {
    webpush.setVapidDetails(`mailto:${site.contact.email}`, pub, priv);
    const payload = JSON.stringify({ title: opts.title, body: opts.body, url: path, tag: 'live' });
    const { data: subs } = await sb.from('push_subscriptions').select('endpoint, p256dh, auth');
    const dead: string[] = [];
    for (let i = 0; i < (subs ?? []).length; i += 50) {
      await Promise.all(
        subs!.slice(i, i + 50).map((s) =>
          webpush
            .sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3 * 3600, urgency: 'high' })
            .then(() => pushed++)
            .catch((e: { statusCode?: number }) => { if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint); }),
        ),
      );
    }
    if (dead.length) { await sb.from('push_subscriptions').delete().in('endpoint', dead); removed = dead.length; }
  }

  const chats = (env('TELEGRAM_NOTIFY_CHATS') ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  let telegramPosts = 0;
  for (const chat_id of chats) {
    const r = await telegram('sendMessage', {
      chat_id,
      text: `🔴 ${opts.title}\n${opts.body}\n\n👉 ${link}`,
      link_preview_options: { url: link, prefer_large_media: true },
      reply_markup: { inline_keyboard: [[{ text: 'Join on the website', url: link }]] },
    }).catch(() => null);
    if (r?.ok) telegramPosts++;
  }

  await sb.from('notify_log').upsert({ key: opts.key, pushed, sent_at: new Date().toISOString() });
  return { sent: true, pushed, removed, telegramPosts, link };
}

/** Lagos date + whether we're in the daily prayer window, for messages and keys. */
export function lagosClock() {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '00';
  const minutes = Number(g('hour')) * 60 + Number(g('minute'));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short' }).format(new Date()));
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hour: g('hour'), minutes, day };
}

/** The automatic "we're live on audio" alert. Used by Seraphmedia's own notice and by the 2-minute check,
 *  with the same key, so whichever comes first sends it and the other does nothing. */
export async function sendAudioLive(origin: string, streamTitle?: string) {
  const { date, hour } = lagosClock();
  return sendLive({ origin, key: `audio-${date}-${hour}`, ...(await audioMessage(streamTitle)), path: '/live/#audio' });
}

export async function audioMessage(streamTitle?: string) {
  const { minutes, day, date } = lagosClock();
  const prayer = day >= 1 && day <= 5 && minutes >= 5 * 60 + 45 && minutes <= 6 * 60 + 40; // Mon–Fri
  if (!prayer) {
    // Name it: the title given on Seraphmedia, else what's on the church calendar / weekly programme now.
    const own = streamTitle && !/^dayspring seraphic church$/i.test(streamTitle.trim()) ? streamTitle.trim() : '';
    const name = own || (await plannedService(new Date()).catch(() => null)) || '';
    return name
      ? { title: `🎙️ ${name} is live`.slice(0, 80), body: `We’re live on audio: ${name}. Listen on the Dayspring website.`.slice(0, 230) }
      : { title: '🎙️ We’re live on audio', body: 'Listen live on the Dayspring website.' };
  }
  // Add today's prayer points (typed by the media team on /Jay-of-clay-09/prayer-points/) when there are any.
  let extra = '';
  const sb = db();
  if (sb) {
    const { data } = await sb.from('prayer_points').select('theme, points').eq('day', date).maybeSingle();
    const pts = (data?.points ?? []) as string[];
    if (data?.theme) extra = ` Today: ${data.theme}.`;
    else if (pts.length) extra = ` Today we pray for: ${pts.slice(0, 2).join('; ')}${pts.length > 2 ? '…' : '.'}`;
  }
  return { title: '🎙️ NMNM (New Morning New Mercy) is live', body: `A Daily Contact — join the prayer on the website now.${extra}`.slice(0, 230) };
}
