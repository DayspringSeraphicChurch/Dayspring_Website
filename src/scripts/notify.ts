// "Notify me when we go live" — Web Push (free, no app needed).
const VAPID = import.meta.env.PUBLIC_VAPID_PUBLIC_KEY as string | undefined;

type State = 'off' | 'on' | 'blocked' | 'ios-install' | 'unsupported' | 'busy';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64ToBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const framed = () => { try { return window.top !== window.self; } catch { return true; } };

async function current(): Promise<State> {
  // Before setup (no key) or inside a preview frame, browsers report "denied" by default: don't show that as blocked.
  if (!VAPID || framed()) return 'off';
  if (!supported()) return isIOS() && !standalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

async function subscribe(): Promise<State> {
  if (!VAPID || framed()) throw new Error('preview');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) }));
  const r = await fetch('/api/push.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
  if (!r.ok) { await sub.unsubscribe(); throw new Error('save'); }
  return 'on';
}

async function unsubscribe(): Promise<State> {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await fetch('/api/push.json', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  }
  return 'off';
}

const LABEL: Record<State, string> = {
  off: 'Notify me when we go live',
  on: 'You’ll be notified ✓',
  blocked: 'Notifications blocked',
  'ios-install': 'Notify me when we go live',
  unsupported: 'Notify me when we go live',
  busy: 'One moment…',
};

const HINT: Partial<Record<State, string>> = {
  on: 'We’ll send one alert each time a service starts. Tap again to turn off.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.',
  'ios-install': 'On iPhone: tap Share ⎋ then “Add to Home Screen”. Open Dayspring from your home screen and tap this button again.',
  unsupported: 'This browser can’t show notifications. Join our Telegram group to hear when we’re live.',
};

export function initNotifyButtons() {
  document.querySelectorAll<HTMLElement>('[data-notify]').forEach(async (box) => {
    const btn = box.querySelector<HTMLButtonElement>('button')!;
    const label = box.querySelector<HTMLElement>('[data-notify-label]')!;
    const hint = box.querySelector<HTMLElement>('[data-notify-hint]')!;
    const set = (s: State, extra?: string) => {
      box.dataset.state = s;
      label.textContent = LABEL[s];
      hint.textContent = extra ?? HINT[s] ?? '';
      btn.setAttribute('aria-pressed', String(s === 'on'));
    };
    set(await current().catch(() => 'unsupported' as State), '');
    btn.addEventListener('click', async () => {
      const s = box.dataset.state as State;
      if (s === 'ios-install' || s === 'unsupported' || s === 'blocked') return set(s);
      set('busy', '');
      try {
        set(s === 'on' ? await unsubscribe() : await subscribe());
      } catch (e) {
        set('off', (e as Error).message === 'preview' ? 'Preview: notifications work on the real website once they are switched on during setup.' : 'Couldn’t turn on notifications. Please try again.');
      }
    });
  });
}
