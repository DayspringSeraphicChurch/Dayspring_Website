// Share buttons ([data-share]) and closing the ⋮ menus when clicking elsewhere.
// Phones use the phone's own share sheet. Computers get a small menu instead, because the
// Windows share window can freeze Chrome.

const phone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let css = false;
function addCss() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
  .sh-menu { position: absolute; z-index: 1000; min-width: 13rem; padding: 0.4rem; border: 1px solid var(--line-dark, transparent); border-radius: 14px; background: var(--d-surface, #fff); box-shadow: 0 18px 40px -12px rgba(20,18,24,.45); display: grid; }
  .sh-menu a, .sh-menu button { display: flex; align-items: center; gap: .6rem; padding: .6rem .8rem; border: 0; border-radius: 10px; background: none; font: inherit; font-size: .95rem; color: var(--text, #141218); text-decoration: none; cursor: pointer; text-align: left; }
  .sh-menu a:hover, .sh-menu button:hover { background: var(--d-warm, #f6f1e7); }
  .sh-menu span { width: 1.4rem; text-align: center; }`;
  document.head.append(s);
}

let open: HTMLElement | null = null;
const close = () => { open?.remove(); open = null; };

export async function shareLink(url: string, title: string, text = '', anchor?: HTMLElement, done?: (m: string) => void) {
  if (phone() && navigator.share) {
    try { await navigator.share({ title, text: text || undefined, url }); } catch {}
    return;
  }
  if (!anchor) {
    try { await navigator.clipboard.writeText(url); done?.('Link copied.'); } catch {}
    return;
  }
  addCss(); close();
  const msg = encodeURIComponent(`${text || title}\n${url}`);
  const u = encodeURIComponent(url);
  const m = document.createElement('div');
  m.className = 'sh-menu'; m.setAttribute('role', 'menu');
  m.innerHTML = `
    <button type="button" data-sh-copy><span>🔗</span>Copy link</button>
    <a href="https://wa.me/?text=${msg}" target="_blank" rel="noopener"><span>💬</span>WhatsApp</a>
    <a href="https://t.me/share/url?url=${u}&text=${encodeURIComponent(text || title)}" target="_blank" rel="noopener"><span>✈️</span>Telegram</a>
    <a href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener"><span>📘</span>Facebook</a>
    <a href="https://x.com/intent/post?text=${encodeURIComponent(text || title)}&url=${u}" target="_blank" rel="noopener"><span>𝕏</span>X (Twitter)</a>
    <a href="mailto:?subject=${encodeURIComponent(title)}&body=${msg}"><span>✉️</span>Email</a>`;
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  const left = Math.min(r.left + scrollX, scrollX + document.documentElement.clientWidth - m.offsetWidth - 8);
  const below = r.bottom + m.offsetHeight + 8 < innerHeight;
  m.style.left = `${Math.max(8, left)}px`;
  m.style.top = `${(below ? r.bottom + 6 : r.top - m.offsetHeight - 6) + scrollY}px`;
  m.querySelector('[data-sh-copy]')!.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); } catch {}
    const btn = m.querySelector<HTMLElement>('[data-sh-copy]')!;
    btn.innerHTML = '<span>✓</span>Link copied';
    done?.('Link copied.');
    setTimeout(close, 900);
  });
  m.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setTimeout(close, 100)));
  open = m;
}

document.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;
  if (open && !open.contains(t) && !t.closest('[data-share]')) close();
  const b = t.closest<HTMLButtonElement>('[data-share]');
  if (b) {
    e.preventDefault();
    if (open) { close(); return; }
    const url = new URL(b.dataset.share || location.href, location.href).href;
    await shareLink(url, b.dataset.title || document.title, '', b);
  }
  document.querySelectorAll<HTMLDetailsElement>('details.more[open]').forEach((d) => { if (!d.contains(t)) d.open = false; });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
