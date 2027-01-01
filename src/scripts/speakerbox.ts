// Joins components/live/SpeakerBox.astro to the speaking itself (scripts/speaker.ts).
import type { PageCtx } from './page';
import { speaker, speakerName, type Look, type Proof } from './speaker';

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

/** onStage: true while they are connected, when the page's own live sound must stop. plain: the other way in. */
export function speakerBox(pg: PageCtx, box: HTMLElement, proof: Proof, name: string, hooks: { onStage?: (on: boolean) => void; plain?: () => void } = {}) {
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
    ready: (on) => { awake(on); part(box, '[data-sp-leave]').hidden = !on; },
    onStage: (on) => hooks.onStage?.(on),
  });
  big.addEventListener('click', me.press);
  part(box, '[data-sp-leave]').addEventListener('click', me.leave);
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

/** The approved speaker's key: in their link (#k=…), then kept on their phone, so the plain page works too. */
export function savedKey() {
  let k = location.hash.match(/^#k=([0-9a-f]{32})$/)?.[1] ?? '';
  try { if (k) localStorage.setItem(KEY, k); else k = localStorage.getItem(KEY) ?? ''; } catch {}
  return k;
}

/** Sets the box up for the owner of this key. Calls refused() when the link is off or unknown. */
export async function approvedBox(pg: PageCtx, box: HTMLElement, k: string, hooks: Parameters<typeof speakerBox>[4], refused: () => void): Promise<void> {
  const proof: Proof = async () => ({ body: { k } });
  let name: string | null;
  try { name = await speakerName(proof); } catch {
    if (!pg.alive()) return;
    show(box, 'wait', 'Opening your link…', 'Your network may be slow. This page keeps trying.');
    pg.later(() => void approvedBox(pg, box, k, hooks, refused), 4000);
    return;
  }
  if (!pg.alive()) return;
  if (name) { speakerBox(pg, box, proof, name, hooks); return; }
  try { localStorage.removeItem(KEY); } catch {}
  refused();
}
