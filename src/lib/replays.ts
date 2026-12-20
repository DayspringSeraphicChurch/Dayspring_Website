// Seraphmedia live-stream replays → the website's audio library ("Live replays" tab).
// Reads the church's Seraphmedia replays feed (RSS). Each new replay is added once, and the media
// team gets a Telegram message offering to announce it. The archive job copies it to Internet
// Archive, because Seraphmedia keeps replays for 14 days only.
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';
import { telegram } from './server';

export const REPLAYS_RSS = 'https://www.seraphmedia.com.ng/api/v1/live/p-2a039723e4/replays.rss';

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : '';
};
const attr = (xml: string, name: string, a: string) => xml.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`, 'i'))?.[1] ?? '';
const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function importReplays(sb: SupabaseClient, site: string) {
  const res = await fetch(env('SERAPHMEDIA_REPLAYS_RSS') || REPLAYS_RSS, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) return 0;
  const xml = await res.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
  let added = 0;
  for (const it of items) {
    const url = unescape(attr(it, 'enclosure', 'url'));
    if (!url) continue;
    const guid = unescape(tag(it, 'guid')) || url;
    const unique = 'sm:' + guid.replace(/[^A-Za-z0-9_-]/g, '').slice(-60);
    const { data: had } = await sb.from('audio_messages').select('id').eq('file_unique', unique).maybeSingle();
    if (had) continue;
    const when = new Date(tag(it, 'pubDate') || Date.now());
    const title = unescape(tag(it, 'title')) || `Live service — ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })}`;
    const dur = tag(it, 'itunes:duration');
    const secs = /^\d+$/.test(dur) ? Number(dur) : dur.split(':').reduce((a, x) => a * 60 + Number(x || 0), 0) || null;
    const { data: row } = await sb.from('audio_messages').insert({
      file_id: '', file_unique: unique, source: 'replay', title: title.slice(0, 160),
      performer: 'Dayspring Seraphic Church (live)', caption: unescape(tag(it, 'description')).replace(/<[^>]+>/g, '').slice(0, 1000) || null,
      duration: secs, size: Number(attr(it, 'enclosure', 'length')) || null, mime: attr(it, 'enclosure', 'type') || 'audio/mpeg',
      posted_at: isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString(), audio_url: url, link: unescape(tag(it, 'link')) || null,
    }).select('id,title').single();
    if (!row) continue;
    added++;
    // Ask the media team whether to announce it on the channel (same buttons as audio sent to the bot).
    for (const id of (env('TELEGRAM_ADMIN_IDS') ?? '').split(',').map((x) => x.trim()).filter(Boolean))
      await telegram('sendMessage', { chat_id: id, text: `🔴 New live replay is on the website (Live replays): “${row.title}”\n${site}/sermons/audio/?a=${row.id}\n\nAnnounce it on the church Telegram channel?`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: '📣 Yes, announce it', callback_data: `aa:${row.id}:yes` }, { text: 'Not now', callback_data: `aa:${row.id}:no` }]] } }).catch(() => null);
  }
  return added;
}
