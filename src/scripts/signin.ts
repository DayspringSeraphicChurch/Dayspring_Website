// Staff sign-in, two-step code and automatic sign-out, shared by every admin page.
import { supabase } from './chat';

/** A random id kept in this browser, so the sign-in log can tell devices apart. */
function deviceId() {
  try {
    let d = localStorage.getItem('ds-device');
    if (!d) { d = crypto.randomUUID(); localStorage.setItem('ds-device', d); }
    return d;
  } catch { return ''; }
}

/** Signs in through the website's server (wrong-password lock, sign-in log, new-device alert), then asks for the two-step code if needed. */
export async function staffSignIn(email: string, password: string): Promise<{ error?: string }> {
  const sb = supabase();
  if (!sb) return { error: 'Sign-in isn’t set up.' };
  let r: Response;
  try {
    r = await fetch('/api/auth/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password, device: deviceId() }) });
  } catch { return { error: 'No connection. Please try again.' }; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return { error: j.error || 'Sign-in failed. Check the email and password.' };
  const { error } = await sb.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
  if (error) return { error: 'Sign-in failed. Please try again.' };
  const ok = await ensureTwoStep();
  if (!ok) { await sb.auth.signOut(); return { error: 'Sign-in needs your 6-digit code.' }; }
  return {};
}

/** If this account has two-step sign-in, asks for the code until it's right (or cancelled). True when done or not needed. */
export async function ensureTwoStep(): Promise<boolean> {
  const sb = supabase();
  if (!sb) return true;
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!data || data.currentLevel === 'aal2' || data.nextLevel !== 'aal2') return true;
  const { data: f } = await sb.auth.mfa.listFactors();
  const factor = f?.totp?.find((x) => x.status === 'verified');
  if (!factor) return true;
  let msg = '';
  for (;;) {
    const code = await askCode(msg);
    if (code === null) return false;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (!error) return true;
    msg = 'That code didn’t work. Check the time on your phone and try the newest code.';
  }
}

function askCode(msg: string): Promise<string | null> {
  return new Promise((done) => {
    const d = document.createElement('dialog');
    d.setAttribute('style', 'border:0;border-radius:18px;padding:1.5rem;max-width:22rem;width:calc(100vw - 2rem);font:inherit;box-shadow:0 30px 80px rgba(0,0,0,.35)');
    d.innerHTML = `<form method="dialog" style="display:grid;gap:.8rem">
      <strong style="font-size:1.15rem">Two-step sign-in</strong>
      <span style="font-size:.92rem;color:#5d596b">Open your authenticator app and type the 6-digit code for Dayspring.</span>
      <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required style="font:inherit;font-size:1.6rem;letter-spacing:.4em;text-align:center;padding:.6rem;border:1.5px solid #ccc;border-radius:12px">
      <span data-m style="color:#b42318;font-size:.88rem;font-weight:600"></span>
      <span style="display:flex;gap:.5rem;justify-content:flex-end"><button type="button" value="cancel" style="font:inherit;padding:.6rem 1rem;border-radius:999px;border:1.5px solid #ccc;background:#fff">Cancel</button><button value="ok" style="font:inherit;font-weight:700;padding:.6rem 1.2rem;border-radius:999px;border:0;background:#ff6600;color:#141218">Continue</button></span>
    </form>`;
    (d.querySelector('[data-m]') as HTMLElement).textContent = msg;
    const input = d.querySelector('input')!;
    d.querySelector('button[value=cancel]')!.addEventListener('click', () => { d.close(); });
    d.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value.trim(); if (/^\d{6}$/.test(v)) { d.dataset.v = v; d.close(); } });
    d.addEventListener('close', () => { done(d.dataset.v ?? null); d.remove(); });
    document.body.append(d);
    d.showModal();
    input.focus();
  });
}

/** Signs staff out after 30 minutes without touching the page (shared phones and office computers). */
const IDLE_MIN = 30;
let idleTimer: number | undefined;
export function startIdleSignOut() {
  const sb = supabase();
  if (!sb || (window as any).__dsIdle) return;
  (window as any).__dsIdle = true;
  const reset = () => {
    try { localStorage.setItem('ds-active', String(Date.now())); } catch {}
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(check, IDLE_MIN * 60_000);
  };
  // Activity in any open tab counts, so one busy tab keeps the others signed in.
  const check = async () => {
    let last = 0;
    try { last = Number(localStorage.getItem('ds-active') || 0); } catch {}
    if (Date.now() - last < IDLE_MIN * 60_000) { idleTimer = window.setTimeout(check, IDLE_MIN * 60_000 - (Date.now() - last)); return; }
    const { data } = await sb.auth.getSession();
    if (!data.session) return;
    await sb.auth.signOut();
    alert('You were signed out after 30 minutes without activity. Please sign in again.');
    location.reload();
  };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
  reset();
}

// On every page that loads this file: a signed-in session that still needs its code asks for it now,
// and the idle sign-out starts.
if (typeof window !== 'undefined') {
  const sb = supabase();
  sb?.auth.getSession().then(async ({ data }) => {
    if (!data.session) return;
    startIdleSignOut();
    if (!(await ensureTwoStep())) { await sb.auth.signOut(); location.reload(); }
  });
}

/** Adds "Forgot password?" under every staff sign-in form (email + password) on the page. */
function addForgotLinks() {
  document.querySelectorAll<HTMLFormElement>('form').forEach((form) => {
    const em = form.querySelector<HTMLInputElement>('input[type=email], input[name=email]');
    if (!em || form.closest('dialog') || !form.querySelector('input[type=password]') || form.querySelector('[data-forgot]')) return;
    const p = document.createElement('p');
    p.style.cssText = 'margin:0.4rem 0 0;font-size:0.9rem';
    p.innerHTML = '<button type="button" data-forgot style="background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer">Forgot password?</button> <span data-forgot-msg role="status" style="display:block;margin-top:0.3rem"></span>';
    form.append(p);
    const msg = p.querySelector<HTMLElement>('[data-forgot-msg]')!;
    p.querySelector('[data-forgot]')!.addEventListener('click', async () => {
      if (!em.value.trim()) { msg.textContent = 'Type your email above first, then tap “Forgot password?”.'; em.focus(); return; }
      msg.textContent = 'Sending…';
      const r = await fetch('/api/auth/forgot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em.value.trim() }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      msg.textContent = j.message || j.error || 'Couldn’t send just now. Please try again.';
    });
  });
}
if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addForgotLinks);
  else addForgotLinks();
  setTimeout(addForgotLinks, 1500); // sign-in forms that appear a little later
}
