// "New message on our website" post on the church Telegram channel (server only).
import { telegram } from './server';
import { env } from './env';

const list = (name: string) => (env(name) ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** Where new-audio announcements go: TELEGRAM_ANNOUNCE_CHAT, or the first of TELEGRAM_SOURCE_CHATS. */
export function announceChat() {
  return (env('TELEGRAM_ANNOUNCE_CHAT') ?? '').trim() || list('TELEGRAM_SOURCE_CHATS')[0] || '';
}

export async function announceAudio(a: { id: number; source?: string | null; title: string; performer?: string | null; caption?: string | null; duration?: number | null }, site: string) {
  const to = announceChat();
  if (!to) return false;
  const mins = a.duration ? ` · ${Math.round(a.duration / 60)} min` : '';
  const by = a.performer ? `\n🎙️ ${a.performer}` : '';
  // Never repeat text that points people elsewhere (e.g. "Listen on Seraphmedia: …").
  const cap = String(a.caption ?? '').split('\n').filter((l) => !/seraphmedia|listen on|https?:\/\//i.test(l)).join('\n').trim();
  const note = cap ? `\n\n${cap.slice(0, 300)}` : '';
  const r = await telegram('sendMessage', {
    chat_id: to,
    text: `🎧 New message on our website\n\n“${a.title}”${by}${mins}${note}\n\nListen or download it on our website 👇`,
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: [[{ text: '▶️ Listen / download', url: `${site}/sermons/audio/?a=${a.id}${a.source === 'replay' ? '&tab=live' : ''}` }]] },
  }).catch(() => null);
  return !!r?.ok;
}
