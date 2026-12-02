// Tiny, safe formatter for letters typed in the admin page (works on the server and in the browser).
//   blank line        → new paragraph
//   ## Heading        → heading
//   > text            → quote
//   - item            → bullet list
//   **bold**, *italic*
//   Bible references like "John 3:16" are left as typed.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

export function renderProse(body: string) {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('## ')) return `<h2>${inline(block.slice(3))}</h2>`;
      const lines = block.split('\n');
      if (lines.every((l) => l.startsWith('>'))) return `<blockquote>${lines.map((l) => inline(l.replace(/^>\s?/, ''))).join('<br>')}</blockquote>`;
      if (lines.every((l) => /^[-•]\s/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^[-•]\s/, ''))}</li>`).join('')}</ul>`;
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('\n');
}

export const readingMinutes = (body: string) => Math.max(1, Math.round(body.split(/\s+/).length / 200));

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 80).replace(/^-|-$/g, '');

/** A short intro for list pages, taken from the first lines of a letter (about 2 sentences, ≤ 180 characters). */
export function autoExcerpt(body: string, max = 180) {
  const text = body
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b && !b.startsWith('## '))
    .join(' ')
    .replace(/^>\s?/gm, '')
    .replace(/^[-•]\s/gm, '')
    .replace(/\*\*?(.+?)\*\*?/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+["”’)]*\s*/g) ?? [];
  let out = '';
  for (const s of sentences) {
    if ((out + s).length > max) break;
    out += s;
  }
  if (out.trim().length >= 60) return out.trim();
  const cut = text.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:–-]+$/, '') + '…';
}
