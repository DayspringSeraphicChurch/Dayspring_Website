// Joins components/live/SpeakerBox.astro to the speaking itself (scripts/speaker.ts).
import type { PageCtx } from './page';
import { joinGroup, speaker, speakerName, type Look, type Proof } from './speaker';

const KEY = 'ds-speaker';
const part = <T extends HTMLElement>(box: HTMLElement, q: string) => box.querySelector<T>(q)!;

/** The line that says what to do now. */
export function show(box: HTMLElement, look: Look, now: string, more = '') {
  box.dataset.now = look;
  // Only when it changes, so screen readers don't repeat it.
  for (const [q, t] of [['[data-sp-do]', now], ['[data-sp-more]', more]]) if (part(box, q).textContent !== t) part(box, q).textContent = t;
}

/** A phone that locks itself can cut the microphone: keep the screen on while they speak or wait to. */
export function keepAwake(pg: PageCtx) {
  let on = false, lock: WakeLockSentinel | null = null;
  const get = async () => {
    if (!on || lock || document.hidden) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
      if (!on) void lock.release();
    } catch { /* not supported, or battery saver */ }
  };
  const set = (v: boolean) => { on = v; if (v) void get(); else void lock?.release(); };
  pg.on(document, 'visibilitychange', () => void get());
  pg.add(() => set(false));
  return set;
}

/** onStage: true while they are connected, when the page's own live sound must stop. plain: the other way in.
 *  ready: from Get ready until they leave. */
export function speakerBox(pg: PageCtx, box: HTMLElement, proof: Proof, name: string, hooks: { onStage?: (on: boolean) => void; plain?: () => void; ready?: (on: boolean) => void } = {}) {
  const awake = keepAwake(pg);
  const big = part<HTMLButtonElement>(box, '[data-sp-big]');
  part(box, '[data-sp-own]').hidden = false;
  const me = speaker(pg, proof, name, {
    say: (...a) => show(box, ...a),
    button: (label, tone = 'go') => { big.hidden = !label; big.textContent = label; big.dataset.tone = tone; },
    level: (v) => { part(box, '[data-sp-level]').hidden = v === null; part(box, '[data-sp-bar]').style.width = `${Math.min(100, Math.round((v ?? 0) * 160))}%`; },
    people: (list) => {
      part(box, '[data-sp-stage]').hidden = !list.length;
      part(box, '[data-sp-people]').replaceChildren(...list.map((p) => Object.assign(document.createElement('li'), {
        textContent: `${p.muted ? '🔇' : p.speaking ? '🔊' : '🎙️'} ${p.name}${p.muted ? ', muted' : p.speaking ? ', speaking' : ', microphone on'}`,
      })));
    },
    ready: (on) => { hooks.ready?.(on); awake(on); part(box, '[data-sp-leave]').hidden = !on; },
    onStage: (on) => hooks.onStage?.(on),
  });
  big.addEventListener('click', me.press);
  part(box, '[data-sp-leave]').addEventListener('click', () => {
    if (!me.last() || confirm('You are the last person keeping this live on air. If nobody else comes on, it ends in 5 minutes. Leave?')) me.leave();
  });
  box.querySelector('[data-sp-plain]')?.addEventListener('click', () => { if (me.active()) me.leave(); hooks.plain?.(); });
  // Leaving the page takes them off the stage, so the browser asks first (as in scripts/stage.ts).
  pg.on(window, 'beforeunload', (e) => { if (me.active()) e.preventDefault(); });
  pg.on(document, 'astro:before-preparation', (e) => {
    if (!me.active()) return;
    e.preventDefault();
    (window as unknown as { dsLoader?: { hide: () => void } }).dsLoader?.hide();
  });
  return me;
}

const HEX = '([0-9a-f]{32})';
const cookie = () => document.cookie.match(new RegExp(`(?:^|; )${KEY}=${HEX}`))?.[1] ?? '';

/** The approved speaker's key: in their own link (#k=…), then kept on their phone, so the plain page works too.
 *  The cookie (set by /api/speaker.json) lasts; what we save ourselves covers the time before it is set. */
function savedKey() {
  let k = location.hash.match(new RegExp(`^#k=${HEX}$`))?.[1] ?? '';
  try { if (k) localStorage.setItem(KEY, k); else k = cookie() || (localStorage.getItem(KEY) ?? ''); } catch { k ||= cookie(); }
  return k;
}
/** The group's link (#join=…), from Admin → Go live. */
const invited = () => location.hash.match(new RegExp(`^#join=${HEX}$`))?.[1] ?? '';
/** They came by a speaker's link. */
export const byLink = () => /^#(k|join)=/.test(location.hash);

/** This phone belongs to a speaker, or they came by a speaker's link. */
export const isSpeaker = () => !!(savedKey() || invited());

type Hooks = Parameters<typeof speakerBox>[4];

/** For an approved speaker, or someone with the group's link: sets the box up and returns true.
 *  refused() runs when the link is switched off or unknown. */
export function speakHere(pg: PageCtx, box: HTMLElement, hooks: Hooks, refused: () => void): boolean {
  const k = savedKey(), g = invited();
  if (!k && !g) return false;
  // Already known on this phone: the group's link just opens their own button.
  if (k) void approved(pg, box, k, hooks, g ? () => join(pg, box, g, hooks, refused) : refused);
  else join(pg, box, g, hooks, refused);
  return true;
}

function start(pg: PageCtx, box: HTMLElement, k: string, name: string, hooks: Hooks) {
  // Once the phone remembers them, take the key out of the address, so it isn't shared with the page.
  if (byLink() && cookie() === k) history.replaceState(history.state, '', location.pathname + location.search);
  speakerBox(pg, box, async () => ({ body: { k } }), name, hooks);
}

async function approved(pg: PageCtx, box: HTMLElement, k: string, hooks: Hooks, refused: () => void): Promise<void> {
  let name: string | null;
  try { name = await speakerName(async () => ({ body: { k } })); } catch {
    if (!pg.alive()) return;
    show(box, 'wait', 'Opening your microphone button…', 'Your network may be slow. This page keeps trying.');
    pg.later(() => void approved(pg, box, k, hooks, refused), 4000);
    return;
  }
  if (!pg.alive()) return;
  if (name) return start(pg, box, k, name, hooks);
  try { localStorage.removeItem(KEY); } catch {}
  refused();
}

/** The group's link: their name once, and from then on they are an approved speaker on this phone. */
function join(pg: PageCtx, box: HTMLElement, g: string, hooks: Hooks, refused: () => void) {
  const form = part<HTMLFormElement>(box, '[data-sp-join]'), go = form.querySelector('button')!;
  show(box, 'do', 'Type your name to speak on our lives', 'You do this once. After that, open our Live page on this phone and tap “Speak on the live”.');
  form.hidden = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (go.disabled) return;
    go.disabled = true;
    const j = await joinGroup(g, String(new FormData(form).get('name'))).catch(() => null);
    go.disabled = false;
    if (!pg.alive()) return;
    if (j?.k) {
      form.hidden = true;
      try { localStorage.setItem(KEY, j.k); } catch {}
      start(pg, box, j.k, j.name, hooks);
    } else if (j?.error === 'unknown') { form.hidden = true; refused(); }
    else if (j?.error === 'name') show(box, 'do', 'Please check your name', 'Use 2 to 40 letters.');
    else if (j?.error === 'many') show(box, 'do', 'The list of speakers is full', 'Please tell the media team.');
    else show(box, 'do', 'That did not go through', 'Check your network, then tap Continue again.');
  });
}
