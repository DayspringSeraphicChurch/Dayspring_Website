// Sleep timer for the audio library. One timer for the whole site: it is set in the library's player and
// carries on in the bottom player (PlayDock) when the listener opens another page.
//
//  • It counts to a clock time, and is checked by the sound's own 'timeupdate' events as well as a timer:
//    phones slow timers down while the screen is locked, but those events keep coming while sound plays.
//  • The last seconds fade out. iPhones don't let websites change the volume, so there it simply stops.
//  • 'end' stops when the message that is playing finishes (whoever plays it asks ended()).
export type SleepMode = 'off' | 'time' | 'end';
const KEY = 'ds-sleep';
const FADE = 20_000;

let mode: SleepMode = 'off';
let minutes = 0;
let until = 0;
let el: HTMLAudioElement | null = null;
let onStop: (() => void) | null = null;
let full: number | null = null; // volume before the fade began
let tick = 0;
const watchers = new Set<() => void>();

const tell = () => watchers.forEach((f) => f());
const unfade = () => { if (full !== null && el) el.volume = full; full = null; };

function set(m: SleepMode, mins = 0) {
  unfade();
  mode = m;
  minutes = m === 'time' ? mins : 0;
  until = m === 'time' ? Date.now() + mins * 60_000 : 0;
  run();
  tell();
}
function run() {
  clearInterval(tick);
  if (mode === 'time') tick = window.setInterval(check, 1000);
}
function check() {
  if (mode !== 'time') return;
  const left = until - Date.now();
  if (left <= 0) {
    const playing = !!el && !el.paused;
    el?.pause();
    set('off'); // also puts the volume back, now that it is silent
    if (playing) onStop?.();
    return;
  }
  if (left < FADE && el && !el.paused) {
    full ??= el.volume;
    el.volume = full * (left / FADE);
  }
  tell();
}

export const sleep = {
  set,
  off: () => { if (mode !== 'off') set('off'); },
  mode: () => mode,
  minutes: () => minutes,
  /** "29:41", "End" or "" (off). */
  label() {
    if (mode !== 'time') return mode === 'end' ? 'End' : '';
    const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },
  /** The player whose sound the timer stops, and what to do once it has. */
  attach(audio: HTMLAudioElement, stopped: () => void) {
    if (el !== audio) {
      unfade();
      el?.removeEventListener('timeupdate', check);
      el = audio;
      el.addEventListener('timeupdate', check);
    }
    onStop = stopped;
  },
  /** The message finished: true when the timer was set to stop here. */
  ended() {
    if (mode !== 'end') return false;
    set('off');
    onStop?.();
    return true;
  },
  /** Called with every change and every second; returns the undo. */
  onChange(f: () => void) { watchers.add(f); return () => { watchers.delete(f); }; },
  /** Leaving with an ordinary page load: keep the timer for the next page only if the sound goes with it. */
  handOver(playing: boolean) {
    try {
      if (playing && mode !== 'off') sessionStorage.setItem(KEY, JSON.stringify({ mode, minutes, until }));
      else sessionStorage.removeItem(KEY);
    } catch {}
  },
};

// Pick up what the previous page left (once).
try {
  const s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  sessionStorage.removeItem(KEY);
  if (s?.mode === 'end' || (s?.mode === 'time' && s.until > Date.now())) { ({ mode, minutes, until } = s); run(); }
} catch {}
