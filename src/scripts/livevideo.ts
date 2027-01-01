// The live video, kept in ONE place for the whole visit.
//
// A browser reloads an <iframe> whenever it is moved in the page (and a smooth page change replaces the
// whole <body>), so handing the video from the Live page to the corner player and back restarted it. Here
// the iframe sits outside <body>, directly in <html>, and never moves in the document: it is only laid
// over whichever box should show it (the Live page's screen, or the corner player's frame).
type Info = { playerState?: number; muted?: boolean };
type Flags = { dsWatching?: boolean; dsVideoPlaying?: boolean };

let host: HTMLElement | null = null;
let frame: HTMLIFrameElement | null = null;
let target: HTMLElement | null = null;
let floating = false;
let raf = 0;
let state = -1;
let muted = true;
const subs = new Set<() => void>();

// window.dsWatching = playing with the sound on. LiveChat reads it before each attendance ping.
function changed() {
  const w = window as unknown as Flags;
  w.dsVideoPlaying = !!frame && state === 1;
  w.dsWatching = w.dsVideoPlaying && !muted;
  subs.forEach((f) => f());
}

const post = (msg: object) => frame?.contentWindow?.postMessage(JSON.stringify(msg), '*');
const hello = () => post({ event: 'listening', id: 'live', channel: 'widget' });

window.addEventListener('message', (e: MessageEvent) => {
  if (!frame || e.source !== frame.contentWindow || !/(^|\.)youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
  let d: { event?: string; info?: Info | number } | null;
  try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
  if (!d) return;
  if (d.event === 'onStateChange' && typeof d.info === 'number') state = d.info;
  if (d.info && typeof d.info === 'object') {
    if (typeof d.info.playerState === 'number') state = d.info.playerState;
    if (typeof d.info.muted === 'boolean') muted = d.info.muted;
  }
  changed();
});

// Follow the box every frame: things above it can open, close or change order at any time.
function follow() {
  raf = requestAnimationFrame(follow);
  if (!host) return;
  const r = target?.isConnected ? target.getBoundingClientRect() : null;
  if (!r || !r.width) { host.style.visibility = 'hidden'; return; }
  const want: Record<string, string> = {
    visibility: 'visible',
    position: floating ? 'fixed' : 'absolute',
    // In the page: above its content, below the sticky header (50). Floating: just above the dock (70).
    zIndex: floating ? '71' : '1',
    left: `${r.left + (floating ? 0 : scrollX)}px`,
    top: `${r.top + (floating ? 0 : scrollY)}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    borderRadius: floating ? '0 0 16px 16px' : getComputedStyle(target!).borderRadius,
  };
  const s = host.style as unknown as Record<string, string>;
  for (const k in want) if (s[k] !== want[k]) s[k] = want[k];
}

export const liveVideo = {
  /** Start a live video (browsers only allow it to start by itself when muted). Replaces any other. */
  open(src: string) {
    this.close();
    const u = new URL(src);
    for (const [k, v] of Object.entries({ autoplay: '1', mute: '1', playsinline: '1', enablejsapi: '1', origin: location.origin })) u.searchParams.set(k, v);
    frame = document.createElement('iframe');
    frame.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube refuses to play (Error 153) without it
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.title = 'Live service';
    frame.style.cssText = 'display:block;width:100%;height:100%;border:0';
    frame.addEventListener('load', () => { hello(); setTimeout(hello, 1500); });
    frame.src = u.toString();
    host = document.createElement('div');
    host.style.cssText = 'visibility:hidden;overflow:hidden;background:#000';
    host.append(frame);
    document.documentElement.append(host);
    follow();
  },
  /** Show it over this box: `corner` for the floating player, otherwise part of the page. */
  showIn(el: HTMLElement, corner = false) { target = el; floating = corner; },
  close() {
    cancelAnimationFrame(raf);
    host?.remove();
    host = frame = target = null;
    state = -1; muted = true;
    changed();
  },
  unmute() { ['unMute', 'playVideo'].forEach((func) => post({ event: 'command', func, args: [] })); },
  mute() { post({ event: 'command', func: 'mute', args: [] }); },
  src: () => frame?.src ?? null,
  playing: () => !!frame && state === 1,
  muted: () => muted,
  /** Called whenever it starts, stops or is muted / unmuted. */
  onChange(fn: () => void) { subs.add(fn); },
};
