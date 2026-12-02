// Shared helpers for Travailing Prayer excerpts (from the Telegram group).
export type Excerpt = { id: number; day: string; body: string; photo_file_id: string | null; posted_at: string; hidden?: boolean };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Telegram text → safe HTML paragraphs (keeps line breaks and links). */
export function excerptHtml(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>')}</p>`)
    .join('');
}
export const dayLabel = (day: string) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
