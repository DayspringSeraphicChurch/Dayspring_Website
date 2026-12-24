// Page lifecycle for smooth (client-side) navigation — Option 2, built in parts.
//
// On pages that use Astro's <ClientRouter /> (see SMOOTH_PATHS in Base.astro), moving between pages does
// not reload the browser: the new page's <body> is swapped in. Bundled <script>s then run only ONCE, so
// any code that binds to the page must run again for every page, and must stop its timers / listeners /
// live connections when the page is left. onPage() does both, and on ordinary pages it simply runs once.
//
//   onPage('[data-thing]', (ctx) => {          // runs only on pages that contain [data-thing]
//     ctx.every(refresh, 60_000);              // setInterval, cleared when the page is left
//     ctx.on(window, 'resize', fit);           // window/document listener, removed when left
//     ctx.add(() => channel.unsubscribe());    // anything else to undo
//   });
export type PageCtx = {
  every: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  later: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  on: <K extends string>(target: EventTarget, type: K, fn: EventListenerOrEventListenerObject, opts?: AddEventListenerOptions | boolean) => void;
  add: (undo: () => void) => void;
  /** true until this page is left (for async work that finishes late). */
  alive: () => boolean;
};

export const smooth = () => !!document.querySelector('meta[name="astro-view-transitions-enabled"]');

export function onPage(guard: string | null, fn: (ctx: PageCtx) => void | (() => void)) {
  let undo: (() => void)[] = [];
  let live = false;
  const ctx: PageCtx = {
    every: (f, ms) => { const h = setInterval(f, ms); undo.push(() => clearInterval(h)); return h; },
    later: (f, ms) => { const h = setTimeout(f, ms); undo.push(() => clearTimeout(h)); return h; },
    on: (t, type, f, o) => { t.addEventListener(type, f, o); undo.push(() => t.removeEventListener(type, f, o)); },
    add: (u) => { undo.push(u); },
    alive: () => live,
  };
  const run = () => {
    if (guard && !document.querySelector(guard)) return;
    live = true;
    try { const u = fn(ctx); if (typeof u === 'function') undo.push(u); } catch (e) { console.error(e); }
  };
  const stop = () => { live = false; const u = undo; undo = []; u.reverse().forEach((f) => { try { f(); } catch { /* ignore */ } }); };
  if (smooth()) {
    document.addEventListener('astro:page-load', run);
    document.addEventListener('astro:before-swap', stop);
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else run();
}
