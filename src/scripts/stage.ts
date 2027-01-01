// "Speak on this live" on /live/, and the speakers' own page /speak/: Seraphmedia's stage panel, in a frame. It shows who is on stage, who is
// muted and who is speaking, and lets a visitor ask to speak, mute, unmute and leave. No account needed.
// A leader accepts each person (Admin → Go live). The stage exists only while the broadcast runs in a
// studio (ours or Seraphmedia's), so on /live/ the box stays hidden until the panel says it is open.
// Docs: https://www.seraphmedia.com.ng/developers#live-stage
import type { PageCtx } from './page';

const ORIGIN = 'https://www.seraphmedia.com.ng';

/** onStage(true) when this visitor goes on stage: our own players must stop, or they hear themselves late.
 *  onState: for a page of its own (/speak/), which always shows the box and says what is happening. */
export function stagePanel(pg: PageCtx, box: HTMLElement, onStage: (on: boolean) => void, onState?: (state: string, muted: boolean) => void) {
  const holder = box.querySelector<HTMLElement>('[data-stage-frame]')!;
  const note = box.querySelector<HTMLElement>('[data-stage-note]');
  let frame: HTMLIFrameElement | null = null;
  let state = '';
  const taking = () => state === 'asking' || state === 'on_stage'; // closing now would lose their place

  function set(next: string) {
    const was = state === 'on_stage';
    state = next;
    const on = state === 'on_stage';
    if (note) note.hidden = !on;
    if (on !== was) onStage(on);
  }
  function open() {
    if (frame) return;
    const f = (frame = document.createElement('iframe'));
    f.title = 'Who is on stage, and ask to speak';
    f.allow = 'microphone; autoplay';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.style.cssText = 'display:block;width:100%;height:360px;border:0';
    // No word from the panel at all: show it anyway, it explains itself.
    f.addEventListener('load', () => pg.later(() => { if (frame === f && !state) box.hidden = false; }, 8000));
    f.src = `${ORIGIN}/embed/stage/${box.dataset.stage}`;
    holder.replaceChildren(f);
  }
  function close() {
    set('');
    frame = null;
    holder.replaceChildren();
    box.hidden = true;
  }

  pg.on(window, 'message', ((e: MessageEvent) => {
    if (!frame || e.origin !== ORIGIN || e.source !== frame.contentWindow || e.data?.source !== 'seraphmedia-stage') return;
    set(String(e.data.state ?? ''));
    if (onState) onState(state, e.data.muted === true);
    else box.hidden = state === 'closed';
  }) as EventListener);
  // Note who is on stage for the record the leaders see (lib/stageLog.ts).
  pg.every(() => { if (state === 'on_stage') void fetch('/api/stage-log.json', { method: 'POST' }).catch(() => null); }, 10_000);
  // Leaving the page takes them off the stage, so the browser asks first. Cancelling a smooth page change
  // makes Astro do an ordinary one, which brings up the same question.
  pg.on(window, 'beforeunload', (e) => { if (taking()) e.preventDefault(); });
  pg.on(document, 'astro:before-preparation', (e) => {
    if (!taking()) return;
    e.preventDefault();
    (window as unknown as { dsLoader?: { hide: () => void } }).dsLoader?.hide(); // they may stay
  });
  pg.add(() => { frame = null; });

  return {
    /** Still closed: ask again, in case the panel doesn't notice the broadcast starting by itself. */
    again() { if (frame && state === 'closed') frame.src = frame.src; },
    /** on = the channel this stage belongs to is on air. */
    onAir(on: boolean) { if (on) open(); else if (frame && !taking()) close(); },
  };
}
