import { onPage } from './page';
// Adds a show/hide "eye" button inside every password box on the site (including ones added later,
// e.g. in dialogs). The password is hidden again when the form is submitted.
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

function enhance(input: HTMLInputElement) {
  if (input.dataset.pwEye) return;
  input.dataset.pwEye = '1';
  const wrap = document.createElement('span');
  wrap.className = 'pw-wrap';
  input.parentNode!.insertBefore(wrap, input);
  wrap.append(input);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pw-eye';
  b.setAttribute('aria-label', 'Show password');
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = EYE;
  b.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.innerHTML = show ? EYE_OFF : EYE;
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    b.setAttribute('aria-pressed', String(show));
    input.focus();
  });
  wrap.append(b);
  input.form?.addEventListener('submit', () => { input.type = 'password'; b.innerHTML = EYE; b.setAttribute('aria-pressed', 'false'); });
}
const scan = (root: ParentNode) => root.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(enhance);
onPage(null, (ctx) => {
  scan(document);
  const mo = new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n instanceof HTMLElement) { if (n.matches('input[type="password"]')) enhance(n as HTMLInputElement); else scan(n); } })));
  mo.observe(document.body, { childList: true, subtree: true });
  ctx.add(() => mo.disconnect());
});
