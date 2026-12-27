// Seraphmedia live-stream replays → the website's audio library ("Live replays" tab).
// Reads the church's Seraphmedia replays feed (RSS). Each new replay is added once, and the media
// team gets a Telegram message offering to announce it. The archive job copies it to Internet
// Archive, because Seraphmedia keeps replays for 14 days only.
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';
import { telegram } from './server';
import { audioTeamChats } from './alerts';
import { seraphKeys } from './seraph';
import { expandCalendar, loadFeed } from './calendar';
import { services } from '../data/site';
import { partRenames, previousReplay, type ReplayRow } from './replayParts';

export const REPLAYS_RSS = 'https://www.seraphmedia.com.ng/api/v1/live/p-2a039723e4/replays.rss';

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : '';
};
const attr = (xml: string, name: string, a: string) => xml.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`, 'i'))?.[1] ?? '';
const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function importReplays(sb: SupabaseClient, site: string) {
  // Every Seraphmedia key we stream on (main page + channel), plus an optional extra feed URL.
  const feeds = [...seraphKeys().map((k) => `https://www.seraphmedia.com.ng/api/v1/live/${k}/replays.rss`), env('SERAPHMEDIA_REPLAYS_RSS')].filter(Boolean) as string[];
  const items: string[] = [];
  for (const url of [...new Set(feeds)]) {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!res?.ok) continue;
    items.push(...[...(await res.text()).matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]));
  }
  if (!items.length) return 0;
  // Oldest first, so Part 1 is on the site (and its message sent) before Part 2.
  const at = (it: string) => Date.parse(tag(it, 'pubDate')) || Date.now();
  items.sort((a, b) => at(a) - at(b));
  let added = 0;
  for (const it of items) {
    const url = unescape(attr(it, 'enclosure', 'url'));
    if (!url) continue;
    const guid = unescape(tag(it, 'guid')) || url;
    const unique = 'sm:' + guid.replace(/[^A-Za-z0-9_-]/g, '').slice(-60);
    const { data: had } = await sb.from('audio_messages').select('id').eq('file_unique', unique).maybeSingle();
    if (had) continue;
    const when = new Date(tag(it, 'pubDate') || Date.now());
    // Our own title, not Seraphmedia's ("Dayspring Seraphic Church, Sunday, … at 9:35").
    const raw = unescape(tag(it, 'title')).replace(/^Dayspring Seraphic Church[,:\s–-]*/i, '').trim();
    const date = when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
    const service = /^sunday/i.test(date) ? 'Sunday Service' : /^tuesday/i.test(date) ? 'Tuesday Service' : /^thursday/i.test(date) ? 'Thursday Service' : 'Live service';
    // First choice: the title the media team gave the broadcast on Seraphmedia (saved while it was live).
    const { data: live } = await sb.from('live_peaks').select('title,started_at').lte('started_at', new Date(when.getTime() + 45 * 60e3).toISOString())
      .gte('started_at', new Date(when.getTime() - 8 * 3600e3).toISOString()).not('title', 'is', null).order('started_at', { ascending: false }).limit(1).maybeSingle();
    const generic = !raw || /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*day,/i.test(raw) || /^dayspring/i.test(raw);
    const dur = tag(it, 'itunes:duration');
    const secs = /^\d+$/.test(dur) ? Number(dur) : dur.split(':').reduce((a, x) => a * 60 + Number(x || 0), 0) || null;
    // Second choice: what was on the church calendar / weekly programme when the stream started
    // (e.g. "Prayer Meeting", "Carol Service"). The feed's pubDate is when it ENDED.
    const began = new Date(when.getTime() - (secs ?? 0) * 1000);
    const planned = await plannedService(began).catch(() => null);
    const day = date.replace(/^\w+,\s*/, '');
    const named = (live?.title && !/^dayspring seraphic church$/i.test(live.title.trim()) ? live.title.trim() : '')
      || (!generic ? raw : planned ? `${planned} — ${day}` : '');
    const posted = isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString();
    const nearby = await replaysAround(sb, posted);
    // Nothing says what this was: if it carries on from another replay, it's the same service.
    const prev = named ? undefined : previousReplay(nearby, { id: 0, title: '', posted_at: posted, duration: secs });
    const title = (named || prev?.auto_title || `${service} — ${day}`).slice(0, 160);
    const { data: row } = await sb.from('audio_messages').insert({
      file_id: '', file_unique: unique, source: 'replay', title,
      // No caption: Seraphmedia's description sends people to Seraphmedia; we want them on our site.
      performer: 'Dayspring Seraphic Church (live)', caption: null,
      duration: secs, size: Number(attr(it, 'enclosure', 'length')) || null, mime: attr(it, 'enclosure', 'type') || 'audio/mpeg',
      posted_at: posted, audio_url: url, link: unescape(tag(it, 'link')) || null,
    }).select('id,title').single();
    if (!row) continue;
    added++;
    // Remember the name we chose, so a rename by the media team can be told apart (fails quietly until the column is added).
    await sb.from('audio_messages').update({ auto_title: title }).eq('id', row.id);
    // The stream dropped and came back: name the pieces Part 1, Part 2 …
    const renamed: string[] = [];
    for (const n of partRenames(nearby, { id: row.id, title, posted_at: posted, duration: secs, auto_title: title })) {
      // Only if the name is still what we read, in case someone renamed it this moment.
      const { data: done } = await sb.from('audio_messages').update({ title: n.to }).eq('id', n.id).eq('title', n.from).select('id').maybeSingle();
      if (!done) continue;
      if (n.id === row.id) row.title = n.to;
      else renamed.push(`#${n.id} is now “${n.to}”`);
    }
    const partNote = renamed.length ? `\n\nThe stream restarted, so the earlier replay was renamed too: ${renamed.join(', ')}.` : '';
    // Ask the media team whether to announce it on the channel (same buttons as audio sent to the bot).
    for (const id of await audioTeamChats())
      await telegram('sendMessage', { chat_id: id, text: `🔴 New live replay is on the website (Live replays): “${row.title}”\n${site}/sermons/audio/?a=${row.id}&tab=live${partNote}\n\nAnnounce it on the church Telegram channel?`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: '📣 Yes, announce it', callback_data: `aa:${row.id}:yes` }, { text: 'Not now', callback_data: `aa:${row.id}:no` }], [{ text: '✏️ Rename it first', callback_data: `rn:${row.id}` }]] } }).catch(() => null);
  }
  return added;
}

/** Live replays that ended within 12 hours of this time. */
async function replaysAround(sb: SupabaseClient, posted: string): Promise<ReplayRow[]> {
  const t = new Date(posted).getTime(), span = 12 * 3600e3;
  // select('*'), not a list: naming auto_title would fail until the column is added.
  const { data } = await sb.from('audio_messages').select('*').eq('source', 'replay')
    .gte('posted_at', new Date(t - span).toISOString()).lte('posted_at', new Date(t + span).toISOString());
  return (data ?? []) as ReplayRow[];
}

export const REPLAY_DAYS = 45;
const WARN_DAYS = 5;

/** Live replays are kept 45 days unless the media team taps "Keep". Five days before, ask them. */
export async function replayRetention(sb: SupabaseClient, site: string) {
  const day = 864e5, now = Date.now();
  const admins = await audioTeamChats();
  // Ask about the ones reaching day 40.
  const { data: soon, error } = await sb.from('audio_messages').select('id,title,posted_at,duration').eq('source', 'replay').eq('keep', false).is('warned_at', null)
    .lt('posted_at', new Date(now - (REPLAY_DAYS - WARN_DAYS) * day).toISOString()).limit(20);
  if (error) return; // columns not added yet
  const special = await keepSpecial(sb, soon ?? []);
  for (const r of (soon ?? []).filter((x) => !special.has(x.id))) {
    const goes = new Date(new Date(r.posted_at).getTime() + REPLAY_DAYS * day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });
    for (const id of admins)
      await telegram('sendMessage', { chat_id: id, text: `⏳ Live replay “${r.title}” will be removed from the website on ${goes} (45 days).\n${site}/sermons/audio/?a=${r.id}&tab=live\n\nKeep it for good, or let it go?`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: '📌 Keep it', callback_data: `rk:${r.id}:keep` }, { text: '🗑️ Let it go', callback_data: `rk:${r.id}:drop` }]] } }).catch(() => null);
    await sb.from('audio_messages').update({ warned_at: new Date().toISOString() }).eq('id', r.id);
  }
  // Remove the ones past 45 days that nobody chose to keep.
  const cut = new Date(now - REPLAY_DAYS * day).toISOString();
  const { data: old } = await sb.from('audio_messages').select('id,posted_at,duration').eq('source', 'replay').eq('keep', false).lt('posted_at', cut).limit(50);
  const spared = await keepSpecial(sb, old ?? []);
  const go = (old ?? []).map((r) => r.id).filter((id) => !spared.has(id));
  if (go.length) await sb.from('audio_messages').delete().in('id', go);
}

/** The church calendar event (or weekly service) that was on when a stream started, by name. */
export async function plannedService(began: Date): Promise<string | null> {
  const ev = await calendarEventAt(began);
  if (ev) return ev;
  const lagos = new Date(began.getTime() + 3600e3);
  const at = (t: string) => { const [h, m] = t.slice(11, 16).split(':').map(Number); return h * 60 + m; };
  const mins = lagos.getUTCHours() * 60 + lagos.getUTCMinutes();
  const wd = lagos.getUTCDay();
  const svc = services.find((s) => s.day === wd && Math.abs(at(`0000-00-00T${s.start}`) - mins) <= 120);
  return svc ? svc.name : null;
}

/** Title of the timed church-calendar event on when a stream began; null if none; undefined if the calendar can't be read. */
export async function calendarEventAt(began: Date): Promise<string | null | undefined> {
  const lagos = new Date(began.getTime() + 3600e3); // Lagos is UTC+1 all year
  const day = lagos.toISOString().slice(0, 10);
  const mins = lagos.getUTCHours() * 60 + lagos.getUTCMinutes();
  const at = (t: string) => { const [h, m] = t.slice(11, 16).split(':').map(Number); return h * 60 + m; };
  try {
    const { ics } = await loadFeed();
    const hit = expandCalendar(ics, day, day).filter((e) => !e.allDay && e.start.startsWith(day))
      .map((e) => ({ e, gap: Math.abs(at(e.start) - mins) }))
      .filter((x) => x.gap <= 90 || (at(x.e.start) <= mins && mins <= at(x.e.end.startsWith(day) ? x.e.end : day + 'T23:59')))
      .sort((a, b) => a.gap - b.gap)[0];
    return hit ? hit.e.title.trim() : null;
  } catch { return undefined; /* calendar unavailable */ }
}

/** A special service: on the church calendar, and not one of the regular weekly services or the daily prayer. */
async function isSpecialService(began: Date): Promise<string | null> {
  const t = await calendarEventAt(began);
  if (!t) return null;
  const n = t.toLowerCase();
  const regular = [...services.map((s) => s.name), 'nmnm', 'new morning new mercy', 'prayer hour'].map((x) => x.toLowerCase());
  return regular.some((r) => n.includes(r) || r.includes(n)) ? null : t;
}

/** Replays of special services are kept for good (marked keep), so the clear-out never removes them. */
async function keepSpecial(sb: SupabaseClient, rows: { id: number; posted_at: string; duration?: number | null }[]) {
  const kept = new Set<number>();
  for (const r of rows) {
    const began = new Date(new Date(r.posted_at).getTime() - (r.duration ?? 0) * 1000);
    if (await isSpecialService(began).catch(() => null)) { await sb.from('audio_messages').update({ keep: true }).eq('id', r.id); kept.add(r.id); }
  }
  return kept;
}
