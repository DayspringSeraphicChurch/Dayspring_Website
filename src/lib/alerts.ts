// Telegram alerts to team members who chose them in Team & access (needs their Telegram ID).
// Server only.
import { db, telegram } from './server';
import { env } from './env';
import type { AlertKind } from '../data/admin';

/** Send `text` to every active team member who ticked this alert. Returns how many got it. */
/** `alsoUsers`: team members (user ids) who get it regardless of their ticks, e.g. a form's maker and sharers. */
export async function alertTeam(kind: AlertKind, text: string, button?: { text: string; url: string }, alsoUsers: string[] = []) {
  const sb = db();
  if (!sb) return 0;
  // Staff: only the alerts they ticked. Full access: every alert except the ones they switched off.
  const { data, error } = await sb.from('admin_staff').select('user_id, telegram_id, role, alerts, alerts_muted').eq('active', true).neq('telegram_id', '');
  if (error) return 0; // alerts not set up yet (supabase-office-alerts.sql)
  const wants = (s: { role: string; alerts?: string[]; alerts_muted?: string[] }) =>
    s.role === 'owner' ? !(s.alerts_muted ?? []).includes(kind) : (s.alerts ?? []).includes(kind);
  const ids = [...new Set((data ?? []).filter((s) => wants(s) || alsoUsers.includes(s.user_id)).map((s) => String(s.telegram_id ?? '').trim()).filter(Boolean))];
  let sent = 0;
  for (const chat_id of ids) {
    const r = await telegram('sendMessage', {
      chat_id,
      text: text.slice(0, 4000),
      link_preview_options: { is_disabled: true },
      ...(button ? { reply_markup: { inline_keyboard: [[button]] } } : {}),
    }).catch(() => null);
    if (r?.ok) sent++;
  }
  return sent;
}

/** WhatsApp link for a Nigerian number as typed (080…, +234…), or '' if it doesn't look like one. */
export function waLink(phone: string) {
  const d = String(phone ?? '').split('/')[0].replace(/\D/g, '');
  const n = d.startsWith('234') ? d : d.startsWith('0') ? '234' + d.slice(1) : d.length === 10 ? '234' + d : d;
  return n.length >= 12 && n.length <= 13 ? `https://wa.me/${n}` : '';
}

/** Telegram chats that get the new-audio / live-replay prompts (and may tap their buttons): the IDs in
 *  TELEGRAM_ADMIN_IDS plus everyone in Team & access with the "New audio & live replays" alert. */
export async function audioTeamChats(): Promise<string[]> {
  const fixed = (env('TELEGRAM_ADMIN_IDS') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const sb = db();
  if (!sb) return fixed;
  const { data } = await sb.from('admin_staff').select('telegram_id, role, alerts, alerts_muted').eq('active', true).neq('telegram_id', '');
  const team = (data ?? []).filter((s) => (s.role === 'owner' ? !(s.alerts_muted ?? []).includes('audio') : (s.alerts ?? []).includes('audio')))
    .map((s) => String(s.telegram_id ?? '').trim()).filter(Boolean);
  return [...new Set([...fixed, ...team])];
}
