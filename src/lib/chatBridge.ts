// One live chat with Seraphmedia (server only). Our own database stays the chat people see here; this
// copies messages both ways while we're on air on the channel in site.seraph.control:
//   ours → Seraphmedia   with SERAPHMEDIA_CHAT_KEY
//   Seraphmedia → ours   from their public list of the last 50 messages
// Run by /api/chat-bridge when someone sends, or when a page sees a message we don't have yet.
// Safe to run twice at once: each message has one client_id there and one sm_id here.
// Docs: https://www.seraphmedia.com.ng/developers (Live chat)
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';
import { site } from '../data/site';
import { seraphLive } from './seraph';
import { deletedThere } from './chatGone';

const CHAT = `https://www.seraphmedia.com.ng/api/v1/live/${site.seraph.control}/chat`;
const SEND_WITHIN = 2 * 60_000; // an older unsent message is out of place in their chat

type Row = { id: number; created_at: string; name: string; body: string; device: string | null; sm_id: string | null };
type Theirs = { id: string; author: string; is_host?: boolean; body: string; at: string };

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** The same UUID every time for the same message, so sending it again can't post it twice. */
const uuidFor = (id: number) => { const h = sha(`dayspring-chat-${id}`); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };

async function sendOurs(sb: SupabaseClient) {
  const key = env('SERAPHMEDIA_CHAT_KEY');
  if (!key) return;
  const { data } = await sb.from('chat_messages').select('id,created_at,name,body,device,sm_id').eq('room', 'live').eq('hidden', false).is('sm_id', null)
    .gte('created_at', new Date(Date.now() - SEND_WITHIN).toISOString()).order('created_at').limit(10);
  for (const m of (data ?? []) as Row[]) {
    const post = () => fetch(CHAT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      // author_ref lets their host mute one person; they never show it.
      body: JSON.stringify({ client_id: uuidFor(m.id), author: m.name.slice(0, 40), author_ref: sha(`ds:${m.device ?? m.id}`).slice(0, 32), text: m.body }),
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    let res = await post();
    if (!res || res.status >= 500) res = await post();
    if (res?.status === 409 || res?.status === 401) return; // off air, or the key is wrong: nothing more will go
    if (!res?.ok) continue;
    const id = ((await res.json().catch(() => null)) as { data?: { id?: unknown } } | null)?.data?.id;
    if (id != null) await sb.from('chat_messages').update({ sm_id: String(id) }).eq('id', m.id).is('sm_id', null);
  }
}

/** Their list, or null if it can't be read. */
async function readTheirs() {
  const res = await fetch(CHAT, { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } }).catch(() => null);
  const data = res?.ok ? ((await res.json().catch(() => null)) as { data?: Theirs[] } | null)?.data : null;
  if (!Array.isArray(data)) return null;
  return data
    .filter((t) => t?.id != null && typeof t.body === 'string' && t.body.trim() && !isNaN(Date.parse(t.at)))
    .map((t) => ({ ...t, id: String(t.id) }));
}

async function takeTheirs(sb: SupabaseClient) {
  const [list, air] = await Promise.all([readTheirs(), seraphLive()]);
  if (!list) return;
  const since = air.live && air.key === site.seraph.control ? air.since : undefined;
  const oldest = Math.min(Date.parse(since ?? '') || Date.now(), ...list.map((t) => Date.parse(t.at)));
  const { data, error } = await sb.from('chat_messages').select('id,created_at,name,body,device,sm_id').eq('room', 'live')
    .gte('created_at', new Date(oldest - 120_000).toISOString()).limit(1000);
  if (error) return;
  const rows = (data ?? []) as Row[];
  const have = new Set(rows.map((r) => r.sm_id).filter(Boolean));
  const fresh: Record<string, unknown>[] = [];
  for (const t of list) {
    if (have.has(t.id)) continue;
    const name = (String(t.author ?? '').trim() || 'Guest').slice(0, 40), body = t.body.trim().slice(0, 500);
    // One of ours, sent a moment ago by another run that hasn't saved its id yet.
    const own = rows.find((r) => !r.sm_id && r.device && r.name.trim() === name && r.body.trim() === body && Math.abs(Date.parse(r.created_at) - Date.parse(t.at)) < 120_000);
    if (own) { own.sm_id = t.id; await sb.from('chat_messages').update({ sm_id: t.id }).eq('id', own.id).is('sm_id', null); continue; }
    fresh.push({ room: 'live', sm_id: t.id, name, body, from_admin: t.is_host === true, created_at: new Date(t.at).toISOString() });
  }
  if (fresh.length) await sb.from('chat_messages').upsert(fresh, { onConflict: 'sm_id', ignoreDuplicates: true });
  // Deleted by the host on Seraphmedia: hide it here too. Look twice, so one bad answer can't empty the chat.
  if (!deletedThere(rows, list, since).length) return;
  await new Promise((r) => setTimeout(r, 1500));
  const again = await readTheirs();
  const gone = again ? deletedThere(deletedThere(rows, list, since), again, since).map((r) => r.id) : [];
  if (gone.length) await sb.from('chat_messages').update({ hidden: true }).in('id', gone).eq('hidden', false);
}

let last = 0;
export async function bridgeChat(sb: SupabaseClient) {
  await sendOurs(sb);
  if (Date.now() - last < 1500) return; // many pages can ask at the same moment
  last = Date.now();
  await takeTheirs(sb);
}
