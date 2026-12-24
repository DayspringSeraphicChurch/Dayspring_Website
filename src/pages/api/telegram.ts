// Telegram bot webhook: audio and voice messages posted in our Telegram group/channel
// (or forwarded to the bot by the media team) appear on the website's Listen page.
//
// Media team commands in a private chat with the bot:
//   /start           → shows your Telegram ID (to add to TELEGRAM_ADMIN_IDS)
//   /list            → last 10 audio messages with their numbers
//   /title 12 New    → rename audio #12
//   /hide 12, /show 12
//
// NMNM prayer excerpts (Monday–Friday only): a picture posted in the group between 6:25 and 6:45 AM whose
// text (read by Gemini, GEMINI_API_KEY) says "Travailing Prayer" or any text that mentions "Travailing" / #PrayerExcerpt, is saved and shown on
// /live/nmnm/. Pictures forwarded to the bot by the media team count too. Edits are picked up.
import type { APIRoute } from 'astro';
import { youtubeLive } from '../../lib/youtube';
import { seraphLive } from '../../lib/seraph';
import { db, json, sameSecret, telegram } from '../../lib/server';
import { env } from '../../lib/env';
import { handleTaskButton } from '../../lib/followup';
import { announceAudio, announceChat } from '../../lib/announce';
import { audioTeamChats } from '../../lib/alerts';
import { sendLive, sentRecently, resumedWithin, lagosClock, audioMessage, siteUrl } from '../../lib/notify';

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
  if (/travail|nmnm|new\s*morning,?\s*new\s*merc/i.test(`${title} ${m.caption ?? ''}`)) {
    const when = new Date(((m.forward_origin?.date ?? m.date) as number) * 1000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
    return `NMNM (New Morning New Mercy) — ${when}`;
  }
  return title;
}

/**
 * Reads the text in a picture with Gemini (free key in GEMINI_API_KEY) to confirm it is a
 * Travailing Prayer excerpt. Returns null when there's no key or the check couldn't run.
 */
async function readPrayerImage(fileId: string): Promise<{ travailing: boolean; text: string } | null> {
  const key = env('GEMINI_API_KEY');
  if (!key) return null;
  try {
    const file = await telegram('getFile', { file_id: fileId });
    if (!file?.ok) return null;
    const img = await fetch(`https://api.telegram.org/file/bot${env('TELEGRAM_BOT_TOKEN')}/${file.result.file_path}`);
    if (!img.ok) return null;
    const data = Buffer.from(await img.arrayBuffer()).toString('base64');
    const model = env('GEMINI_MODEL') || 'gemini-3.8-flash';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        contents: [{ parts: [
          { inlineData: { mimeType: 'image/jpeg', data } },
          { text: 'Read all the text in this church graphic exactly as written, keeping line breaks (leave out logos and small footer text such as "EVERY WEEKDAY AT 6AM" or "LIVE"). Set travailing to true only if the image shows "New Morning New Mercy", "NMNM", "#NMNM", "Travailing Prayer" or "#TravailingPrayer" in any capitalisation.' },
        ] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { travailing: { type: 'BOOLEAN' }, text: { type: 'STRING' } }, required: ['travailing', 'text'] } },
      }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const out = JSON.parse(j?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null');
    return out && typeof out.travailing === 'boolean' ? { travailing: out.travailing, text: String(out.text ?? '').trim() } : null;
  } catch {
    return null;
  }
}

export const POST: APIRoute = async ({ request }) => {
  if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token'), env('TELEGRAM_WEBHOOK_SECRET'))) return json({ ok: false }, 401);
  const update = await request.json().catch(() => null);
  // "Announce on Telegram" button under a new audio the media team sent the bot.
  if (update?.callback_query?.data?.startsWith('aa:')) {
    const cb = update.callback_query;
    const sbx = db();
    const ok = (await audioTeamChats()).includes(String(cb.from?.id));
    const [, idS, act] = String(cb.data).split(':');
    const done = (text: string) => telegram('answerCallbackQuery', { callback_query_id: cb.id, text });
    if (!ok || !sbx) { await done('Only the media team can do this.'); return json({ ok: true }); }
    const edit = (extra: string) => cb.message && telegram('editMessageReplyMarkup', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } }).then(() => telegram('sendMessage', { chat_id: cb.message.chat.id, text: extra, reply_parameters: { message_id: cb.message.message_id } }));
    if (act === 'no') { await done('OK, not announced.'); await edit('Not announced. It’s still on the website.'); return json({ ok: true }); }
    const { data: au } = await sbx.from('audio_messages').select('id,source,title,performer,caption,duration,size,audio_url').eq('id', Number(idS)).maybeSingle();
    if (!au) { await done('That audio was removed.'); return json({ ok: true }); }
    // Big files (over 20 MB) only play once the archive copy is done — hold the announcement until then.
    if (!au.audio_url && (au.size ?? 0) > 20 * 1024 * 1024) {
      await sbx.from('audio_messages').update({ announce_pending: true, announce_chat: String(cb.message?.chat?.id ?? cb.from?.id) }).eq('id', au.id);
      await done('Will announce once it’s ready ⏳');
      await edit('⏳ This one is still being copied to the website (big file). I’ll post it to the channel automatically the moment it can be played, and tell you here.');
      return json({ ok: true });
    }
    const r = await announceAudio(au, siteUrl(new URL(request.url).origin));
    await done(r ? 'Announced ✅' : 'Couldn’t post to the channel.');
    await edit(r ? `📣 Announced on Telegram.` : '⚠️ Couldn’t post to the channel. Is the bot an admin there with “Post messages” on?');
    return json({ ok: true });
  }
  // "✏️ Rename": ask for the new name as a reply (Telegram opens the keyboard with a reply box).
  if (update?.callback_query?.data?.startsWith('rn:')) {
    const cb = update.callback_query;
    const sbx = db();
    const done = (text: string) => telegram('answerCallbackQuery', { callback_query_id: cb.id, text });
    if (!(await audioTeamChats()).includes(String(cb.from?.id)) || !sbx) { await done('Only the media team can do this.'); return json({ ok: true }); }
    const id = Number(String(cb.data).split(':')[1]);
    const { data: au } = await sbx.from('audio_messages').select('id,title').eq('id', id).maybeSingle();
    if (!au) { await done('That audio was removed.'); return json({ ok: true }); }
    await done('Type the new name');
    await telegram('sendMessage', { chat_id: cb.message?.chat?.id ?? cb.from.id, text: `✏️ Rename #${au.id}\nNow: “${au.title}”\n\nReply to this message with the new name.`, reply_markup: { force_reply: true, input_field_placeholder: 'New name, e.g. REBOOT - DAY 2' } });
    return json({ ok: true });
  }
  // Live replay retention: "Keep it" / "Let it go".
  if (update?.callback_query?.data?.startsWith('rk:')) {
    const cb = update.callback_query;
    const sbx = db();
    const [, idS, act] = String(cb.data).split(':');
    const answer = (text: string) => telegram('answerCallbackQuery', { callback_query_id: cb.id, text });
    if (!(await audioTeamChats()).includes(String(cb.from?.id)) || !sbx) { await answer('Only the media team can do this.'); return json({ ok: true }); }
    const { data: au } = await sbx.from('audio_messages').select('id,title').eq('id', Number(idS)).maybeSingle();
    let note = '';
    if (!au) note = 'Already removed.';
    else if (act === 'keep') { await sbx.from('audio_messages').update({ keep: true }).eq('id', au.id); note = `📌 Kept for good by ${cb.from?.first_name ?? 'the media team'}.`; }
    else { await sbx.from('audio_messages').delete().eq('id', au.id); note = `🗑️ Removed from the website by ${cb.from?.first_name ?? 'the media team'}.`; }
    await answer(note);
    if (cb.message) await telegram('editMessageText', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: `${cb.message.text ?? ''}

${note}` }).catch(() => null);
    return json({ ok: true });
  }
  // Follow-up task buttons (Reached / No answer / …).
  if (update?.callback_query?.data?.startsWith('fu:')) {
    const sbx = db();
    if (sbx) await handleTaskButton(sbx, update.callback_query).catch(() => null);
    return json({ ok: true });
  }
  const edited = !!(update?.edited_channel_post ?? update?.edited_message);
  const m = update?.channel_post ?? update?.message ?? update?.edited_channel_post ?? update?.edited_message;
  const sb = db();
  if (!m || !sb) return json({ ok: true });

  const chat = m.chat ?? {};
  const isPrivate = chat.type === 'private';
  const admins = list('TELEGRAM_ADMIN_IDS');
  const fromAdmin = isPrivate && admins.includes(String(m.from?.id));
  const sources = list('TELEGRAM_SOURCE_CHATS');
  const fromSource = !isPrivate && (sources.includes(String(chat.id)) || (chat.username && sources.includes('@' + chat.username.toLowerCase())));
  const reply = (text: string) => telegram('sendMessage', { chat_id: chat.id, text, reply_parameters: { message_id: m.message_id } });
  // Tidy up on any activity from the church's group, so week-old excerpts go even when none is posted.
  if (fromSource) await purgeOldExcerpts(sb);

  // A live voice/video chat started in our group/channel. Only announce it if we are ALSO live on the
  // website (Seraphmedia audio or YouTube) — people in the group can already see the Telegram call,
  // and a "join on the website" message when nothing is playing there just confuses them.
  if (fromSource && m.video_chat_started) {
    const [video, audio] = await Promise.all([youtubeLive(), seraphLive()]);
    // A restart within 20 minutes of the last break is the same service: say nothing.
    if ((video.live || audio.live) && !(await resumedWithin(22, false)) && !(await sentRecently(90))) {
      const { date, hour } = lagosClock();
      const a = await audioMessage(audio.title);
      await sendLive({ origin: new URL(request.url).origin, key: `tg-${date}-${hour}`, title: a.title.replace('on audio', 'on Telegram & the website'), body: a.body, path: '/live/#audio' });
    }
    return json({ ok: true });
  }

  // Reply to "✏️ Rename #12" with the new name.
  const text: string = m.text ?? '';
  const asked = String(m.reply_to_message?.text ?? '').match(/^✏️ Rename #(\d+)/);
  if (isPrivate && asked && m.reply_to_message?.from?.is_bot && text.trim() && !text.startsWith('/')) {
    if (!(await audioTeamChats()).includes(String(m.from?.id))) return json({ ok: true });
    const id = Number(asked[1]);
    const name = text.trim().replace(/\s+/g, ' ').slice(0, 160);
    const { data: au } = await sb.from('audio_messages').update({ title: name }).eq('id', id).select('id,source').maybeSingle();
    if (!au) { await reply('That audio was removed.'); return json({ ok: true }); }
    await telegram('sendMessage', { chat_id: chat.id, text: `✅ Renamed #${id} to “${name}” on the website.\n\nAnnounce it on the church Telegram channel now?`, reply_parameters: { message_id: m.message_id },
      reply_markup: { inline_keyboard: [[{ text: '📣 Yes, announce it', callback_data: `aa:${id}:yes` }, { text: 'Not now', callback_data: `aa:${id}:no` }], [{ text: '✏️ Rename again', callback_data: `rn:${id}` }]] } });
    return json({ ok: true });
  }

  // Commands (private chat)
  if (isPrivate && text.startsWith('/')) {
    if (text.startsWith('/start')) {
      await reply(`Hello! Your Telegram ID is ${m.from?.id}.${fromAdmin ? '\nYou are on the media team: forward any audio here and it will appear on the website.' : '\nTo get finance alerts (requests to approve, money paid), give this number to the church office.'}`);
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
    } else if (cmd === '/announce') {
      // /announce 12 → post "New message on our website" for #12. /announce alone → the latest live replay.
      const q = sb.from('audio_messages').select('id,source,title,performer,caption,duration');
      const { data: au } = id ? await q.eq('id', id).maybeSingle() : await q.eq('source', 'replay').order('posted_at', { ascending: false }).limit(1).maybeSingle();
      if (!au) await reply(id ? `There's no #${id}.` : 'No live replay yet.');
      else await reply((await announceAudio(au, siteUrl(new URL(request.url).origin))) ? `📣 Announced #${au.id} “${au.title}” on the channel.` : '⚠️ Couldn’t post to the channel. Is the bot an admin there with “Post messages” on?');
    } else {
      await reply('Commands: /list, /title 12 New title (or tap ✏️ Rename on a message), /hide 12, /show 12, /announce 12 (or /announce for the latest live replay)');
    }
    return json({ ok: true });
  }

  // Travailing Prayer excerpt (text post, or a picture with a caption) → website.
  const words: string = (m.text ?? m.caption ?? '').trim();
  const isExcerpt = (() => {
    if (audioOf(m) || !(fromSource || fromAdmin)) return false;
    if (fromAdmin && (m.photo?.length || /#prayerexcerpt/i.test(words))) return true; // sent to the bot by the media team on purpose
    // Everything picked up automatically must be from Monday–Friday (Lagos time). Weekend posts are
    // flyers and announcements, never the daily excerpt.
    const t = new Date(((m.forward_origin?.date ?? m.date) as number) * 1000);
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t);
    const g = (k: string) => p.find((x) => x.type === k)?.value ?? '';
    if (!['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(g('weekday'))) return false;
    const mins = Number(g('hour')) * 60 + Number(g('minute'));
    const inWindow = mins >= 6 * 60 + 25 && mins <= 6 * 60 + 45;
    // Pictures (with or without a caption) only count in the 6:25–6:45 AM slot — a flyer with a long
    // caption at another time is an announcement.
    if (m.photo?.length) return inWindow;
    // A long text post about Travailing Prayer (or tagged #prayerexcerpt) on a weekday.
    return words.length >= 60 && /travail|nmnm|new\s*morning,?\s*new\s*merc|#prayerexcerpt/i.test(words);
  })();
  // Second check for pictures: read the text in the image. It must say "Travailing Prayer".
  let readText = '';
  if (isExcerpt && m.photo?.length && !(words.length >= 60 && /travail|nmnm|new\s*morning,?\s*new\s*merc/i.test(words))) {
    const seen = await readPrayerImage(m.photo[m.photo.length - 1].file_id);
    if (seen) {
      if (!seen.travailing && !fromAdmin) return json({ ok: true }); // some other picture: ignore
      readText = seen.text;
    } else if (!fromAdmin) {
      // Couldn't read it (AI busy): the 6:25–6:45 posting time alone decides.
    }
  }
  if (isExcerpt) {
    const at = ((m.forward_origin?.date ?? m.date) as number) * 1000;
    const day = new Date(at).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
    const photo = m.photo?.length ? m.photo[m.photo.length - 1].file_id : null;
    const row = {
      day,
      body: (readText || words).replace(/#prayerexcerpt/gi, '').trim().slice(0, 8000),
      photo_file_id: photo,
      tg_chat: m.forward_origin?.chat?.id ?? chat.id,
      tg_msg: m.forward_origin?.message_id ?? m.message_id,
      posted_at: new Date(at).toISOString(),
    };
    // One excerpt per day. The first one picked up stands; a later post the same day is ignored,
    // unless the media team sends it to the bot on purpose, which replaces that day's excerpt.
    // (An edit of the same Telegram message just updates it.)
    const { data: same } = await sb.from('prayer_excerpts').select('id,tg_chat,tg_msg').eq('day', day).limit(1);
    const other = same?.[0] && !(Number(same[0].tg_chat) === Number(row.tg_chat) && Number(same[0].tg_msg) === Number(row.tg_msg)) ? same[0] : null;
    if (other && !fromAdmin) return json({ ok: true });
    const { error } = other
      ? await sb.from('prayer_excerpts').update({ ...row, hidden: false }).eq('id', other.id)
      : await sb.from('prayer_excerpts').upsert(row, { onConflict: 'tg_chat,tg_msg' });
    await purgeOldExcerpts(sb);
    if (fromAdmin && !edited) await reply(error ? 'Sorry, that excerpt could not be saved.' : `✅ Prayer excerpt for ${day} is on the website: ${siteUrl(new URL(request.url).origin)}/live/nmnm/`);
    return json({ ok: true });
  }

  const a = audioOf(m);
  if (!a || !(fromSource || fromAdmin)) return json({ ok: true });

  const origin = m.forward_origin;
  const postedAt = new Date(((origin?.date ?? m.date) as number) * 1000).toISOString();
  const originChat = origin?.chat ?? (fromSource ? chat : null);
  const originId = origin?.message_id ?? (fromSource ? m.message_id : null);
  const link = originChat?.username && originId ? `https://t.me/${originChat.username}/${originId}` : null;

  // Same audio sent again (same Telegram file): update the one row, don't add a second or re-announce.
  const { data: before } = await sb.from('audio_messages').select('id').eq('file_unique', a.file_unique_id).maybeSingle();
  // Same message uploaded again as a new file (same name/length): flag it rather than duplicate silently.
  const { data: twin } = before ? { data: null } : await sb.from('audio_messages').select('id,title').eq('duration', a.duration ?? -1).eq('size', a.file_size ?? -1).limit(1).maybeSingle();
  if (twin && a.duration && a.file_size) {
    if (fromAdmin && !edited) await reply(`ℹ️ This looks like #${twin.id} “${twin.title}”, which is already on the website (same length and size), so I didn’t add it again.`);
    return json({ ok: true });
  }
  const { data, error } = await sb
    .from('audio_messages')
    .upsert(
      { file_id: a.file_id, file_unique: a.file_unique_id, title: titleFor(m, a), performer: a.performer ?? null, caption: m.caption ?? null, duration: a.duration ?? null, size: a.file_size ?? null, mime: a.mime_type ?? (a.kind === 'voice' ? 'audio/ogg' : null), posted_at: postedAt, link, tg_chat: chat.id, tg_msg: m.message_id },
      { onConflict: 'file_unique' },
    )
    .select('id,title')
    .single();

  if (fromAdmin && !edited && before && data) {
    await reply(`ℹ️ #${data.id} “${data.title}” is already on the website, so I didn’t add it twice.`);
    return json({ ok: true });
  }
  if (fromAdmin && !edited) {
    if (error || !data) await reply('Sorry, that audio could not be saved. Please try again.');
    else
      await reply(
        `✅ #${data.id} “${data.title}” is on the website: ${siteUrl(new URL(request.url).origin)}/sermons/audio/` +
          ((a.file_size ?? 0) > MAX_PLAYABLE ? '\n⏳ It is over 20 MB, so it will be copied to our Internet Archive and become playable on the website within about an hour.' : '') +
          `\nRename: /title ${data.id} New title · Hide: /hide ${data.id}`,
      );
    // Not already on our Telegram channel (sent straight to the bot, not forwarded from there)?
    // Offer to announce it on the channel so people go to the website to listen or download.
    const fromOurChannel = !!origin?.chat && (sources.includes(String(origin.chat.id)) || (origin.chat.username && sources.includes('@' + String(origin.chat.username).toLowerCase())));
    if (data && !fromOurChannel && announceChat())
      await telegram('sendMessage', { chat_id: chat.id, text: `Announce “${data.title}” on the church Telegram channel, with a link to listen or download on the website?`, reply_markup: { inline_keyboard: [[{ text: '📣 Yes, announce it', callback_data: `aa:${data.id}:yes` }, { text: 'Not now', callback_data: `aa:${data.id}:no` }], [{ text: '✏️ Rename it first', callback_data: `rn:${data.id}` }]] } });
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
    allowed_updates: ['message', 'channel_post', 'edited_message', 'edited_channel_post', 'callback_query'],
    drop_pending_updates: false,
  });
  const info = await telegram('getWebhookInfo', {});
  return json({ ...(r ?? { error: 'TELEGRAM_BOT_TOKEN is missing' }), allowed_updates: info?.result?.allowed_updates, pending: info?.result?.pending_update_count, last_error: info?.result?.last_error_message });
};

/** Excerpts stay on the website for 7 days (today and the 6 days before), then are deleted. */
function excerptCutoff(now = new Date()) {
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  const d = new Date(today + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - 6);
  return d.toISOString().slice(0, 10);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function purgeOldExcerpts(sb: any) {
  try { await sb.from('prayer_excerpts').delete().lt('day', excerptCutoff()); } catch { /* best effort */ }
}

