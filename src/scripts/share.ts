// Share buttons ([data-share]) and closing the ⋮ menus when clicking elsewhere.
document.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;
  const b = t.closest<HTMLButtonElement>('[data-share]');
  if (b) {
    const url = new URL(b.dataset.share || location.href, location.href).href;
    const title = b.dataset.title || document.title;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); const o = b.textContent; b.textContent = 'Link copied'; setTimeout(() => (b.textContent = o), 1600); }
    } catch {}
  }
  document.querySelectorAll<HTMLDetailsElement>('details.more[open]').forEach((d) => { if (!d.contains(t)) d.open = false; });
});
