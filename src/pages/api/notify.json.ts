// Tell everyone we're live: browser/phone notifications + a post in our Telegram group(s).
//
//  • Automatic: a free scheduler (cron-job.org) calls  GET /api/notify.json?key=CRON_SECRET
//    every 2 minutes around service times. It only sends when YouTube says we're live,
//    and only once per live stream.
//  • Manual: the "Notify everyone" button on /live/admin/ (POST, signed in as media team).
import type { APIRoute } from 'astro';
import webpush from 'web-push';
import { db, isAdmin, json, sameSecret, telegram } from '../../lib/server';
import { youtubeLive } from '../../lib/youtube';
import { env } from '../../lib/env';
import { site } from '../../data/site';

export const prerender = false;

const LIVE_URL = `${site.url}/live/`;

async function send(opts: { key: string; title: string; body: string; force?: boolean }) {
  const sb = db();
  if (!sb) return json({ error: 'Supabase is not set up yet.' }, 503);

  // Once per live stream (the manual button can send again on purpose).
  const { data: done } = await sb.from('notify_log').select('key').eq('key', opts.key).maybeSingle();
  if (done && !opts.force) return json({ sent: false, reason: 'Already sent for this stream.' });

  let pushed = 0;
  let removed = 0;
  const pub = env('PUBLIC_VAPID_PUBLIC_KEY');
  const priv = env('VAPID_PRIVATE_KEY');
  if (pub && priv) {
    webpush.setVapidDetails(`mailto:${site.contact.email}`, pub, priv);
    const payload = JSON.stringify({ title: opts.title, body: opts.body, url: '/live/', tag: 'live' });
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

  // Telegram: post in each group/channel listed in TELEGRAM_NOTIFY_CHATS (bot must be a member/admin).
  const chats = (env('TELEGRAM_NOTIFY_CHATS') ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  let telegramPosts = 0;
  for (const chat_id of chats) {
    const r = await telegram('sendMessage', {
      chat_id,
      text: `🔴 ${opts.title}\n${opts.body}\n\n👉 ${LIVE_URL}`,
      link_preview_options: { url: LIVE_URL, prefer_large_media: true },
      reply_markup: { inline_keyboard: [[{ text: 'Join on the website', url: LIVE_URL }]] },
    }).catch(() => null);
    if (r?.ok) telegramPosts++;
  }

  await sb.from('notify_log').upsert({ key: opts.key, pushed, sent_at: new Date().toISOString() });
  return json({ sent: true, pushed, removed, telegramPosts });
}

// Scheduler (automatic)
export const GET: APIRoute = async ({ url }) => {
  if (!sameSecret(url.searchParams.get('key'), env('CRON_SECRET'))) return json({ error: 'Not allowed' }, 401);
  const live = await youtubeLive();
  if (!live.live || !live.videoId) return json({ sent: false, reason: 'Not live.' });
  return send({ key: live.videoId, title: 'We’re live now!', body: live.title ? `${live.title} — join us on the Dayspring website.` : 'Join us on the Dayspring website.' });
};

// Media team button (manual)
export const POST: APIRoute = async ({ request }) => {
  if (!(await isAdmin(request))) return json({ error: 'Please sign in as media team.' }, 401);
  const body = await request.json().catch(() => ({}));
  const live = await youtubeLive();
  const message = typeof body.message === 'string' && body.message.trim() ? body.message.trim().slice(0, 180) : '';
  return send({
    key: live.videoId ?? `manual-${new Date().toISOString().slice(0, 16)}`,
    title: live.live ? 'We’re live now!' : 'Dayspring Live',
    body: message || (live.title ? `${live.title} — join us on the Dayspring website.` : 'Join us on the Dayspring website.'),
    force: true,
  });
};
