// Are we actually broadcasting right now? Asks the website's live check (YouTube for video,
// Seraphmedia for audio) instead of guessing from service times. One request per page view
// (the server caches it for 60 s), refreshed every minute by whoever subscribes.
export type OnAir = { video: boolean; videoId?: string; title?: string; audio: boolean; listeners?: number };

let inflight: Promise<OnAir> | null = null;
export function onAir(fresh = false): Promise<OnAir> {
  if (!inflight || fresh) {
    inflight = fetch('/api/live.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: { live?: boolean; videoId?: string; title?: string; audio?: { live?: boolean; listeners?: number } }) => ({
        video: !!j.live, videoId: j.videoId, title: j.title, audio: !!j.audio?.live, listeners: j.audio?.listeners,
      }))
      .catch(() => ({ video: false, audio: false })); // can't tell → don't claim we're live
  }
  return inflight;
}

/** Call `fn` now and every minute with the current on-air state. */
export function watchOnAir(fn: (s: OnAir) => void): () => void {
  onAir().then(fn);
  const h = setInterval(() => { if (document.visibilityState === 'visible') onAir(true).then(fn); }, 60_000);
  return () => clearInterval(h);
}
