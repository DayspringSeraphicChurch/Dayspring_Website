// Live chat on our own platform (Supabase free plan: realtime, 200 people at once).
// Without PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY it runs in "preview" mode:
// messages stay in this browser only, so the design can be tried before setup.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { site } from '../data/site';
import { deletedThere } from '../lib/chatGone';

export interface Msg { id: number | string; created_at: string; name: string; body: string; hidden?: boolean; from_admin?: boolean; device?: string | null; edit_hash?: string | null; edited_at?: string | null; sm_id?: string | null }

const URL_ = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
export const chatConfigured = !!(URL_ && KEY);

let client: SupabaseClient | null = null;
export function supabase() {
  if (!client && chatConfigured) client = createClient(URL_!, KEY!, { auth: { persistSession: true } });
  return client;
}

const store = (k: string, v?: string) => {
  try { if (v === undefined) return localStorage.getItem(k) ?? ''; localStorage.setItem(k, v); } catch {}
  return v ?? '';
};
export const deviceId = () => {
  let d = store('ds-device');
  if (!d) { d = crypto.randomUUID(); store('ds-device', d); }
  return d;
};
export const savedName = (v?: string) => store('ds-chat-name', v);

// Editing: a secret key stays in this browser; each message carries only its hash, so nobody else can edit it.
export const EDIT_MS = 15 * 60_000; // the database enforces the same limit (chat_edit)
let editKey = '';
const myKey = () => {
  editKey ||= store('ds-chat-key');
  if (!editKey) { editKey = crypto.randomUUID(); store('ds-chat-key', editKey); }
  return editKey;
};
let hashP: Promise<string | null> | null = null;
/** Hash of this browser's key, or null where the browser can't make one (editing is then simply not offered). */
const myHash = () => hashP ??= (async () => {
  try {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(myKey()));
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
})();

const ROOM = 'live';

/**
 * One chat with Seraphmedia. While we're on air there, look at their public chat every few seconds and ask
 * our server to copy across (/api/chat-bridge) only when it holds something we don't. New messages then
 * reach every page through our own chat, so hiding, reactions and the admin page work on them too.
 */
function watchSeraph(known: Map<string, Msg>, onGone: (m: Msg) => void, onPin?: (p: Pinned | null) => void) {
  const url = `https://www.seraphmedia.com.ng/api/v1/live/${site.seraph.control}/chat`;
  const asked = new Map<string, number>(); // a message hidden here never arrives: stop asking after 3 tries
  let absentBefore = new Set<string>();
  let on = false, stopped = false, since: string | undefined;
  const sync = () => fetch('/api/chat-bridge', { method: 'POST' }).catch(() => null);
  const status = async () => {
    if (document.hidden) return;
    try { const a = (await (await fetch('/api/live.json')).json()).audio; on = !!a?.live && a.key === site.seraph.control; since = on ? a.since : undefined; if (!on) onPin?.(null); } catch {}
  };
  const look = async () => {
    if (!on || document.hidden) return;
    try {
      const r = await fetch(url);
      const j = await r.json();
      const list = j.data as { id: string | number; at: string }[];
      if (stopped || !r.ok || !Array.isArray(list)) return;
      // The message the host pinned. Its format isn't documented, so take the words wherever they are.
      const text = typeof j.pinned === 'string' ? j.pinned : j.pinned?.body ?? j.pinned?.text;
      if (on) onPin?.(typeof text === 'string' && text.trim() ? { body: text.trim().slice(0, 500), author: typeof j.pinned.author === 'string' ? j.pinned.author : '' } : null);
      const there = new Set(list.map((t) => String(t.id)));
      const missing = () => [...there].filter((id) => !known.has(id) && (asked.get(id) ?? 0) < 3);
      // Deleted by the host on Seraphmedia. Missing twice running, so one bad answer can't empty the chat.
      const absent = deletedThere([...known.values()], list, since);
      const gone = absent.filter((m) => absentBefore.has(m.sm_id!));
      absentBefore = new Set(absent.map((m) => m.sm_id!));
      gone.forEach((m) => { known.delete(m.sm_id!); onGone(m); });
      if (!gone.length && !missing().length) return;
      // Pages take turns, so usually one asks and the rest have the message by then.
      await new Promise((r) => setTimeout(r, Math.random() * 2500));
      const still = missing();
      if (stopped || (!gone.length && !still.length)) return;
      still.forEach((id) => asked.set(id, (asked.get(id) ?? 0) + 1));
      await sync();
    } catch {}
  };
  void status().then(look);
  // Back to this page: check at once, not at the next minute.
  const back = () => { if (!document.hidden) void status().then(look); };
  document.addEventListener('visibilitychange', back);
  const timers = [setInterval(status, 60_000), setInterval(look, 6000)];
  return { sent: () => void sync(), stop: () => { stopped = true; document.removeEventListener('visibilitychange', back); timers.forEach(clearInterval); } };
}

/** The message the host pinned on Seraphmedia, while we are on air. */
export type Pinned = { body: string; author: string };

/** Connect to the room. Calls onMessage for history and each new/updated message; onCount with people online. */
export type Reaction = { emoji: string; name: string; device: string; from_admin: boolean };
// Medium-dark skin tone (🏾) on the hands. Twelve, on one row.
export const REACTIONS = ['🙏🏾', '❤️', '🙌🏾', '🔥', '👏🏾', '😂', '👍🏾', '😭', '🎉', '💯', '🕊️', '✨'];

export async function joinChat(opts: { admin?: boolean; onPinned?: (p: Pinned | null) => void; onMessage: (m: Msg) => void; onCount?: (n: number) => void; onStatus?: (s: string) => void; onReactions?: (id: Msg['id'], list: Reaction[]) => void }) {
  const sb = supabase();
  const hash = await myHash();
  /** Was this sent from this browser, less than 15 minutes ago? */
  const canEdit = (m: Msg) => !!hash && m.edit_hash === hash && Date.now() - new Date(m.created_at).getTime() < EDIT_MS;
  if (!sb) {
    const demo: Msg[] = [
      { id: 'd1', created_at: new Date(Date.now() - 240e3).toISOString(), name: 'Dayspring Media', body: 'Welcome to Victory Service! Say hello and tell us where you are watching from 🙌', from_admin: true },
      { id: 'd2', created_at: new Date(Date.now() - 180e3).toISOString(), name: 'Bisi', body: 'Good morning church! Watching from Lagos' },
      { id: 'd3', created_at: new Date(Date.now() - 90e3).toISOString(), name: 'Tunde A.', body: 'Glory to God! Ondo town in the house 🔥' },
    ];
    demo.forEach(opts.onMessage);
    opts.onCount?.(1);
    opts.onStatus?.('preview');
    return {
      send: async (name: string, body: string) => opts.onMessage({ id: crypto.randomUUID(), created_at: new Date().toISOString(), name, body, device: deviceId(), edit_hash: hash }),
      canEdit,
      edit: async (m: Msg, body: string) => opts.onMessage({ ...m, body, edited_at: new Date().toISOString() }),
      setHidden: async () => {},
      react: async (id: Msg['id'], emoji: string, name: string) => opts.onReactions?.(id, [{ emoji, name, device: deviceId(), from_admin: false }]),
    };
  }

  // On the public chat everyone, signed-in media team included, gets the same fresh room: the database only
  // hides old messages from visitors, so apply the same cut-off here. The chat admin page still sees all.
  let q = sb.from('chat_messages').select('*').eq('room', ROOM).order('created_at', { ascending: false }).limit(opts.admin ? 500 : 100);
  if (!opts.admin) {
    let { data: cut, error: ce } = await sb.rpc('chat_view_cutoff'); // media team have their own clear time
    if (ce) ({ data: cut } = await sb.rpc('chat_cutoff'));
    if (typeof cut === 'string') q = q.gte('created_at', cut);
  }
  // Messages that are on Seraphmedia too, by their id there.
  const onSeraph = new Map<string, Msg>();
  const show = opts.onMessage;
  opts = { ...opts, onMessage: (m) => { if (m.sm_id) onSeraph.set(m.sm_id, m); show(m); } };
  const { data } = await q;
  (data ?? []).reverse().forEach((m) => opts.onMessage(m as Msg));
  // Reactions for the messages shown, and a way to re-read one message's reactions.
  const reload = async (ids: Msg['id'][]) => {
    if (!opts.onReactions || !ids.length) return;
    const { data: rs, error } = await sb.from('chat_reactions').select('message_id,emoji,name,device,from_admin').in('message_id', ids as number[]).order('created_at');
    if (error) return; // reactions not set up yet
    const by = new Map<string, Reaction[]>(ids.map((i) => [String(i), []]));
    (rs ?? []).forEach((r) => by.get(String(r.message_id))?.push(r as Reaction));
    by.forEach((list, id) => opts.onReactions!(id, list));
  };
  await reload((data ?? []).map((m) => m.id));

  const ch = sb.channel('room:' + ROOM, { config: { presence: { key: deviceId() } } });
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages', filter: `room=eq.${ROOM}` }, (p) => {
    if (p.new && 'id' in p.new) opts.onMessage(p.new as Msg);
  });
  // Hiding makes a row invisible to members, so the database can't tell them it changed.
  // The admin page broadcasts the ID instead; un-hiding re-reads the row (so it can't be faked).
  ch.on('broadcast', { event: 'moderate' }, async ({ payload }) => {
    const id = payload?.id;
    if (id == null) return;
    if (payload.hidden) return opts.onMessage({ id, hidden: true } as Msg);
    const { data: row } = await sb.from('chat_messages').select('*').eq('id', id).maybeSingle();
    if (row) opts.onMessage(row as Msg);
  });
  // Someone reacted: re-read that message's reactions (from the database, so it can't be faked).
  ch.on('broadcast', { event: 'react' }, ({ payload }) => { if (payload?.id != null) void reload([payload.id]); });
  ch.on('presence', { event: 'sync' }, () => opts.onCount?.(Object.keys(ch.presenceState()).length));
  ch.subscribe(async (s) => {
    opts.onStatus?.(s === 'SUBSCRIBED' ? 'live' : s.toLowerCase());
    if (s === 'SUBSCRIBED' && !opts.admin) await ch.track({ at: Date.now() });
  });

  const seraph = watchSeraph(onSeraph, (m) => show({ ...m, hidden: true }), opts.onPinned);

  return {
    canEdit,
    /** Close the live connection (leaving the page with smooth navigation). */
    leave: () => { seraph.stop(); void sb.removeChannel(ch); },
    send: async (name: string, body: string, fromAdmin = false) => {
      const { error } = await sb.from('chat_messages').insert({ room: ROOM, name, body, device: deviceId(), from_admin: fromAdmin, edit_hash: hash });
      if (error) throw new Error(error.message.includes('wait') ? 'Please wait a moment before sending again.' : 'Message not sent. Please try again.');
      seraph.sent(); // and on to Seraphmedia
    },
    /** Change the words of your own message (everyone's page updates through the realtime feed). */
    edit: async (m: Msg, body: string) => {
      const { data: r, error } = await sb.rpc('chat_edit', { p_message: Number(m.id), p_body: body, p_key: myKey() });
      if (error || !r?.ok) throw new Error(
        r?.error === 'too late' ? 'Messages can only be edited for 15 minutes after sending.'
        : r?.error === 'slow down' ? 'Please wait a moment before editing again.'
        : r?.error === 'not allowed' ? 'This message can’t be edited.'
        : 'Edit not saved. Please try again.');
      opts.onMessage({ ...m, body, edited_at: r.edited_at });
    },
    setHidden: async (id: Msg['id'], hidden: boolean) => {
      const { error } = await sb.from('chat_messages').update({ hidden }).eq('id', id);
      if (error) throw error;
      await ch.send({ type: 'broadcast', event: 'moderate', payload: { id, hidden } });
    },
    react: async (id: Msg['id'], emoji: string, name: string) => {
      const { data: r, error } = await sb.rpc('chat_react', { p_message: Number(id), p_emoji: emoji, p_name: name, p_device: deviceId() });
      if (error || !r?.ok) throw new Error(r?.error === 'slow down' ? 'Easy! Please wait a moment.' : 'Couldn’t react. Please try again.');
      await reload([id]);
      await ch.send({ type: 'broadcast', event: 'react', payload: { id } });
    },
  };
}

/** Draws the reaction chips under a message: tap a chip to add/remove yours, tap "who" to see names. */
export function drawReactions(box: HTMLElement, list: Reaction[], me: string, onTap: (emoji: string) => void) {
  box.replaceChildren();
  const groups = REACTIONS.map((e) => ({ e, rs: list.filter((r) => r.emoji === e) })).filter((g) => g.rs.length);
  for (const g of groups) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rx' + (g.rs.some((r) => r.device === me) ? ' on' : '') + (g.rs.some((r) => r.from_admin) ? ' host' : '');
    b.textContent = `${g.e} ${g.rs.length}`;
    b.title = g.rs.map((r) => r.from_admin ? `${r.name} (media team)` : r.name).join(', ');
    b.addEventListener('click', () => onTap(g.e));
    box.append(b);
  }
  const add = document.createElement('details');
  add.className = 'rx-add';
  add.innerHTML = '<summary aria-label="React">☺︎+</summary>';
  const pick = document.createElement('span');
  pick.className = 'rx-pick';
  REACTIONS.forEach((e) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = e; x.addEventListener('click', () => { add.open = false; onTap(e); }); pick.append(x); });
  add.append(pick);
  box.append(add);
  if (list.length) {
    const who = document.createElement('details');
    who.className = 'rx-who';
    const host = list.find((r) => r.from_admin);
    who.innerHTML = `<summary>${host ? '✓ Seen by the media team · ' : ''}who reacted</summary>`;
    const p = document.createElement('p');
    p.textContent = REACTIONS.map((e) => { const n = list.filter((r) => r.emoji === e).map((r) => r.from_admin ? `${r.name} (media)` : r.name); return n.length ? `${e} ${n.join(', ')}` : ''; }).filter(Boolean).join('  ·  ');
    who.append(p);
    box.append(who);
  }
}

export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' });

/**
 * Fills links marked data-admin-home with the admin address, for signed-in team members only.
 * The address is never written into public pages, so it can't be read from their source or console.
 */
export async function adminHome(): Promise<string | null> {
  const sb = supabase();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  if (!token) return null;
  try {
    const r = await fetch('/api/admin/home', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
    return r.ok ? ((await r.json()).href as string | null) : null;
  } catch { return null; }
}
export async function fillAdminLinks(root: ParentNode = document) {
  const links = root.querySelectorAll<HTMLAnchorElement>('a[data-admin-home]');
  if (!links.length) return;
  const href = await adminHome();
  // data-keep-hidden: the page decides when to show it (e.g. Teacher tools only for teachers).
  links.forEach((a) => { if (href) { a.href = href + (a.dataset.adminHome || ''); if (!a.hasAttribute('data-keep-hidden')) a.hidden = false; } else a.hidden = true; });
}
if (typeof document !== 'undefined') {
  const run = () => void fillAdminLinks();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  document.addEventListener('astro:page-load', run); // smooth navigation: new page, new admin links
  supabase()?.auth.onAuthStateChange((e) => { if (e === 'SIGNED_IN') run(); });
}
