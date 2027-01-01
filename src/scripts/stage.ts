// "Speak on this live" on /live/: Seraphmedia's stage panel, in a frame. It shows who is on stage, who is
// muted and who is speaking, and lets a visitor ask to speak, mute, unmute and leave. No account needed.
// A leader accepts each person (Admin → Go live). The stage exists only while the broadcast runs in a
// studio (ours or Seraphmedia's), so the box stays hidden until the panel says it is open.
// Docs: https://www.seraphmedia.com.ng/developers#live-stage
import type { PageCtx } from './page';

const ORIGIN = 'https://www.seraphmedia.com.ng';

/** onStage(true) when this visitor goes on stage: our own players must stop, or they hear themselves late. */
export function stagePanel(pg: PageCtx, box: HTMLElement, onStage: (on: boolean) => void) {
  const holder = box.querySelector<HTMLElement>('[data-stage-frame]')!;
  const note = box.querySelector<HTMLElement>('[data-stage-note]')!;
  let frame: HTMLIFrameElement | null = null;
  let state = '';
  const taking = () => state === 'asking' || state === 'on_stage'; // closing now would lose their place

  function set(next: string) {
    const was = state === 'on_stage';
    state = next;
    const on = state === 'on_stage';
    note.hidden = !on;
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
    box.hidden = state === 'closed';
  }) as EventListener);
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
    /** on = the channel this stage belongs to is on air. */
    onAir(on: boolean) { if (on) open(); else if (frame && !taking()) close(); },
  };
}
