// Live chat on our own platform (Supabase free plan: realtime, 200 people at once).
// Without PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY it runs in "preview" mode:
// messages stay in this browser only, so the design can be tried before setup.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Msg { id: number | string; created_at: string; name: string; body: string; hidden?: boolean; from_admin?: boolean; device?: string | null }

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

const ROOM = 'live';

/** Connect to the room. Calls onMessage for history and each new/updated message; onCount with people online. */
export async function joinChat(opts: { admin?: boolean; onMessage: (m: Msg) => void; onCount?: (n: number) => void; onStatus?: (s: string) => void }) {
  const sb = supabase();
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
      send: async (name: string, body: string) => opts.onMessage({ id: crypto.randomUUID(), created_at: new Date().toISOString(), name, body, device: deviceId() }),
      setHidden: async () => {},
    };
  }

  const { data } = await sb.from('chat_messages').select('*').eq('room', ROOM).order('created_at', { ascending: false }).limit(opts.admin ? 500 : 100);
  (data ?? []).reverse().forEach((m) => opts.onMessage(m as Msg));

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
  ch.on('presence', { event: 'sync' }, () => opts.onCount?.(Object.keys(ch.presenceState()).length));
  ch.subscribe(async (s) => {
    opts.onStatus?.(s === 'SUBSCRIBED' ? 'live' : s.toLowerCase());
    if (s === 'SUBSCRIBED' && !opts.admin) await ch.track({ at: Date.now() });
  });

  return {
    send: async (name: string, body: string, fromAdmin = false) => {
      const { error } = await sb.from('chat_messages').insert({ room: ROOM, name, body, device: deviceId(), from_admin: fromAdmin });
      if (error) throw new Error(error.message.includes('wait') ? 'Please wait a moment before sending again.' : 'Message not sent. Please try again.');
    },
    setHidden: async (id: Msg['id'], hidden: boolean) => {
      const { error } = await sb.from('chat_messages').update({ hidden }).eq('id', id);
      if (error) throw error;
      await ch.send({ type: 'broadcast', event: 'moderate', payload: { id, hidden } });
    },
  };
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
  supabase()?.auth.onAuthStateChange((e) => { if (e === 'SIGNED_IN') run(); });
}
