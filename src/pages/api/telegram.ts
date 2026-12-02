// Telegram bot webhook: audio and voice messages posted in our Telegram group/channel
// (or forwarded to the bot by the media team) appear on the website's Listen page.
//
// Media team commands in a private chat with the bot:
//   /start           → shows your Telegram ID (to add to TELEGRAM_ADMIN_IDS)
//   /list            → last 10 audio messages with their numbers
//   /title 12 New    → rename audio #12
//   /hide 12, /show 12
import type { APIRoute } from 'astro';
import { db, json, sameSecret, telegram } from '../../lib/server';
import { env } from '../../lib/env';
import { sendLive, sentRecently, lagosClock, audioMessage, siteUrl } from '../../lib/notify';

export const prerender = false;

const MAX_PLAYABLE = 20 * 1024 * 1024; // Telegram lets bots fetch files up to 20 MB

const list = (name: string) => (env(name) ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

function audioOf(m: any) {
  if (m.audio) return { ...m.audio, kind: 'audio' };
  if (m.voice) return { ...m.voice, kind: 'voice' };
  if (m.document && /^audio\//.test(m.document.mime_type ?? '')) return { ...m.document, kind: 'audio' };
  return null;
}

function titleFor(m: any, a: any) {
  const firstLine = (m.caption ?? '').split('\n').map((l: string) => l.trim()).find(Boolean);
  const fromFile = a.file_name?.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ');
  const title = (a.title || firstLine || fromFile || (a.kind === 'voice' ? 'Voice message' : 'Audio message')).slice(0, 160);
  // Daily prayer recordings get one tidy, dated title so they group as a series on the Listen page.
  if (/travail/i.test(`${title} ${m.caption ?? ''}`)) {
    const when = new Date(((m.forward_origin?.date ?? m.date) as number) * 1000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
    return `Travailing Prayer — ${when}`;
  }
  return title;
}

export const POST: APIRoute = async ({ request }) => {
  if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token'), env('TELEGRAM_WEBHOOK_SECRET'))) return json({ ok: false }, 401);
  const update = await request.json().catch(() => null);
  const m = update?.channel_post ?? update?.message;
  const sb = db();
  if (!m || !sb) return json({ ok: true });

  const chat = m.chat ?? {};
  const isPrivate = chat.type === 'private';
  const admins = list('TELEGRAM_ADMIN_IDS');
  const fromAdmin = isPrivate && admins.includes(String(m.from?.id));
  const sources = list('TELEGRAM_SOURCE_CHATS');
  const fromSource = !isPrivate && (sources.includes(String(chat.id)) || (chat.username && sources.includes('@' + chat.username.toLowerCase())));
  const reply = (text: string) => telegram('sendMessage', { chat_id: chat.id, text, reply_parameters: { message_id: m.message_id } });

  // A live voice/video chat just started in our group/channel → tell everyone straight away.
  if (fromSource && m.video_chat_started) {
    if (!(await sentRecently(90))) {
      const { date, hour } = lagosClock();
      const a = await audioMessage();
      await sendLive({ origin: new URL(request.url).origin, key: `tg-${date}-${hour}`, title: a.title.replace('on audio', 'on Telegram & the website'), body: a.body, path: '/live/#audio' });
    }
    return json({ ok: true });
  }

  // Commands (private chat)
  const text: string = m.text ?? '';
  if (isPrivate && text.startsWith('/')) {
    if (text.startsWith('/start')) {
      await reply(`Hello! Your Telegram ID is ${m.from?.id}.${fromAdmin ? '\nYou are on the media team: forward any audio here and it will appear on the website.' : '\nAsk the website admin to add this number to TELEGRAM_ADMIN_IDS.'}`);
      return json({ ok: true });
    }
    if (!fromAdmin) return json({ ok: true });
    const [cmd, idStr, ...rest] = text.split(/\s+/);
    const id = Number(idStr);
    if (cmd === '/list') {
      const { data } = await sb.from('audio_messages').select('id,title,hidden').order('posted_at', { ascending: false }).limit(10);
      await reply((data ?? []).map((r) => `#${r.id} ${r.hidden ? '(hidden) ' : ''}${r.title}`).join('\n') || 'No audio yet.');
    } else if ((cmd === '/hide' || cmd === '/show') && id) {
      await sb.from('audio_messages').update({ hidden: cmd === '/hide' }).eq('id', id);
      await reply(`#${id} is now ${cmd === '/hide' ? 'hidden from' : 'shown on'} the website.`);
    } else if (cmd === '/title' && id && rest.length) {
      await sb.from('audio_messages').update({ title: rest.join(' ').slice(0, 160) }).eq('id', id);
      await reply(`#${id} renamed.`);
    } else {
      await reply('Commands: /list, /title 12 New title, /hide 12, /show 12');
    }
    return json({ ok: true });
  }

  const a = audioOf(m);
  if (!a || !(fromSource || fromAdmin)) return json({ ok: true });

  const origin = m.forward_origin;
  const postedAt = new Date(((origin?.date ?? m.date) as number) * 1000).toISOString();
  const originChat = origin?.chat ?? (fromSource ? chat : null);
  const originId = origin?.message_id ?? (fromSource ? m.message_id : null);
  const link = originChat?.username && originId ? `https://t.me/${originChat.username}/${originId}` : null;

  const { data, error } = await sb
    .from('audio_messages')
    .upsert(
      { file_id: a.file_id, file_unique: a.file_unique_id, title: titleFor(m, a), performer: a.performer ?? null, caption: m.caption ?? null, duration: a.duration ?? null, size: a.file_size ?? null, mime: a.mime_type ?? (a.kind === 'voice' ? 'audio/ogg' : null), posted_at: postedAt, link, tg_chat: chat.id, tg_msg: m.message_id },
      { onConflict: 'file_unique' },
    )
    .select('id,title')
    .single();

  if (fromAdmin) {
    if (error || !data) await reply('Sorry, that audio could not be saved. Please try again.');
    else
      await reply(
        `✅ #${data.id} “${data.title}” is on the website: ${siteUrl(new URL(request.url).origin)}/sermons/audio/` +
          ((a.file_size ?? 0) > MAX_PLAYABLE ? '\n⏳ It is over 20 MB, so it will be copied to our Internet Archive and become playable on the website within about an hour.' : '') +
          `\nRename: /title ${data.id} New title · Hide: /hide ${data.id}`,
      );
  }
  return json({ ok: true });
};

// One-time setup: open /api/telegram?setup=TELEGRAM_WEBHOOK_SECRET in a browser after deploying.
export const GET: APIRoute = async ({ url }) => {
  const secret = env('TELEGRAM_WEBHOOK_SECRET');
  if (!sameSecret(url.searchParams.get('setup'), secret)) return json({ error: 'Not allowed' }, 401);
  const r = await telegram('setWebhook', {
    url: `${url.origin}/api/telegram`,
    secret_token: secret,
    allowed_updates: ['message', 'channel_post'],
    drop_pending_updates: false,
  });
  return json(r ?? { error: 'TELEGRAM_BOT_TOKEN is missing' });
};
