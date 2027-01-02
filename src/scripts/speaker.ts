// Someone who may speak without being let in: an approved speaker (their own link, #k=…) on the Live page or
// /speak/, or a signed-in leader on Admin → Go live. One tap on "Get ready" and the page does the rest:
// it checks the microphone, waits for the live to start, asks Seraphmedia for a place, has our server say yes
// (/api/speaker.json), and joins with the microphone off. After that it is one big Unmute / Mute button.
// If the network drops, or the broadcast restarts, it comes back by itself. When the device that started the live
// goes off, Seraphmedia carries the stage, so whoever is on it keeps the live on air (`holding`).
// Docs: https://www.seraphmedia.com.ng/developers#live-stage (guest API; the sound runs on LiveKit).
import type { PageCtx } from './page';
import type { LocalAudioTrack, Room } from 'livekit-client';
import { site } from '../data/site';

const SLUG = site.seraph.control;
const LIVE = 'https://live.seraphmedia.com.ng';
const SEAT = 'ds-stage-seat';
const KEEP = 'The device that started this live is off, and you are helping to keep it on air, so keep this page open.';
type Person = { id: string | number; name: string; muted: boolean; speaking: boolean };
type Seat = { id?: string; secret: string; at: number };
export type Look = 'wait' | 'do' | 'on';
type UI = {
  say: (look: Look, now: string, more?: string) => void;
  /** The one big button. */
  button: (label: string | null, tone?: 'go' | 'stop') => void;
  level: (v: number | null) => void;
  people: (list: Person[]) => void;
  /** They pressed Get ready, and until they leave. */
  ready: (on: boolean) => void;
  /** Connected, so they hear the stage itself. */
  onStage: (on: boolean) => void;
};
/** What tells our server they may speak: the key from their link, or their sign-in. */
export type Proof = () => Promise<{ body?: object; headers?: Record<string, string> }>;

async function post(url: string, body: object, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, ...(j.data && typeof j.data === 'object' ? j.data : j) } as Record<string, any> & { ok: boolean };
}
const guest = (action: string, more: object) => post(`${LIVE}/stage/guest`, { action, ...more });

async function ours(proof: Proof, body: object) {
  const p = await proof();
  return post('/api/speaker.json', { ...body, ...p.body }, p.headers);
}

/** Whose link is this? null = switched off or unknown. Throws when we can't tell (no network). */
export async function speakerName(proof: Proof): Promise<string | null> {
  const j = await ours(proof, { action: 'me' });
  if (j.ok) return j.name;
  if (j.status === 404) return null;
  throw new Error('busy');
}

/** The group's link: adds them to the approved speakers. */
export const joinGroup = (g: string, name: string) => post('/api/speaker.json', { action: 'join', g, name });

// The place on stage is kept, so a page that reloads (or a phone that restarts it) goes straight back.
function seat(): Seat {
  try { const s = JSON.parse(localStorage.getItem(SEAT) || 'null') as Seat | null; if (s?.secret && Date.now() - s.at < 6 * 3600e3) return s; } catch {}
  return fresh();
}
function keep(s: Seat) { try { localStorage.setItem(SEAT, JSON.stringify(s)); } catch {} return s; }
function fresh() {
  return keep({ secret: [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''), at: Date.now() });
}

export function speaker(pg: PageCtx, proof: Proof, name: string, ui: UI) {
  const lk = import('livekit-client'); // fetched now, so nothing is left to load when the live starts
  lk.catch(() => null);
  let mic: LocalAudioTrack | null = null, meter: { calculateVolume: () => number; cleanup: () => Promise<void> } | null = null;
  let room: Room | null = null;
  let ready = false, busy = false, done = false, nextTry = 0, fails = 0;
  let wantOn = false; // microphone on, as they left it: kept when we reconnect
  let holding = false, alone = false; // the starter's device is gone; nobody else is on stage
  const sounds = new Map<string, HTMLMediaElement>();

  const painted = () => {
    if (!room) return;
    if (wantOn) { ui.say('on', 'You are on. Everyone can hear you', holding ? `Tap Mute when you finish. ${KEEP}` : 'Tap Mute when you finish.'); ui.button('Mute', 'stop'); }
    else { ui.say('do', 'You are on stage, and muted', holding ? `Tap Unmute to speak. ${KEEP}` : 'When it is your turn, tap Unmute and speak.'); ui.button('Unmute', 'go'); }
  };

  async function getMic() {
    const { createLocalAudioTrack, createAudioAnalyser } = await lk;
    mic?.stop(); void meter?.cleanup().catch(() => null);
    mic = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
    meter = createAudioAnalyser(mic, { cloneTrack: true });
  }

  async function begin() {
    if (busy) return;
    busy = true; done = false;
    ui.button(null);
    ui.say('wait', 'Checking your microphone…', 'If your phone asks, tap Allow.');
    try { await getMic(); } catch (e) {
      busy = false;
      const no = (e as Error).name === 'NotAllowedError';
      ui.say('do', no ? 'The microphone is blocked' : 'We could not use your microphone', no ? 'Allow the microphone for this website in your browser settings, then try again.' : 'Close other apps that use it, such as a call, then try again.');
      ui.button('Try again', 'go');
      return;
    }
    busy = false; ready = true; nextTry = 0;
    ui.ready(true);
    void tick();
  }

  /** Ask for a place (or take ours back), get let in, and connect. */
  async function join() {
    let s = seat();
    let state = '';
    if (s.id) {
      state = String((await guest('state', { id: s.id, secret: s.secret })).status ?? '');
      if (state === 'removed') { s = fresh(); finish('A leader has moved you off the stage', 'If that was a mistake, speak to the leader first, then come back on.'); return; }
      if (state === 'gone') { s = fresh(); state = ''; }
    }
    if (state !== 'accepted') {
      if (state !== 'pending') {
        const a = await guest('ask', { slug: SLUG, name, secret: s.secret, ...(s.id ? { id: s.id } : {}) });
        if (!a.id) {
          if (a.error === 'closed') { ui.say('wait', 'Speaking is switched off for this live', 'Ask the leader to allow guests in the studio. This page keeps trying.'); nextTry = Date.now() + 15_000; return; }
          if (a.error === 'not_live') { nextTry = Date.now() + Math.min(5000 * ++fails, 25_000); return waiting(); }
          if (s.id) fresh(); // an old place that no longer counts
          throw new Error(String(a.error ?? 'ask'));
        }
        s = keep({ ...s, id: String(a.id), at: Date.now() });
        state = String(a.status ?? 'pending');
      }
      if (state !== 'accepted') {
        const yes = await ours(proof, { action: 'let-in', id: s.id });
        if (!yes.ok) {
          // Still asking: a leader can let them in by hand, and the next look will see it.
          nextTry = Date.now() + 5000;
          ui.say('wait', yes.error === 'full' ? 'The stage is full for now' : 'Waiting for a leader to let you in', yes.error === 'full' ? 'You will come on when someone leaves.' : 'Keep this page open.');
          return;
        }
      }
    }
    const t = await guest('token', { id: s.id, secret: s.secret });
    if (!t.url || !t.token) throw new Error('token');
    await connect(t.url, t.token);
  }

  async function connect(url: string, token: string) {
    const { Room, RoomEvent, Track, DisconnectReason } = await lk;
    const r = new Room({
      stopLocalTrackOnUnpublish: false, publishDefaults: { stopMicTrackOnMute: false },
      // Short drops: LiveKit picks the call up again. After 6 seconds we join afresh instead, which is quicker.
      reconnectPolicy: { nextRetryDelayInMs: (c) => (c.elapsedMs > 6000 ? null : 400) },
    });
    r.on(RoomEvent.TrackSubscribed, (track, _pub, _who) => {
      if (track.kind !== Track.Kind.Audio) return;
      const a = track.attach();
      sounds.set(track.sid ?? String(sounds.size), a);
      a.style.display = 'none';
      document.body.append(a);
    });
    r.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((a) => a.remove()));
    r.on(RoomEvent.Reconnecting, () => { if (room === r) ui.say('wait', 'Your network dropped. Getting you back…', 'Keep this page open.'); });
    r.on(RoomEvent.Reconnected, () => { if (room === r) painted(); });
    r.on(RoomEvent.Disconnected, (why) => {
      if (room !== r) return;
      // The same person on a second page: the newer one keeps the place, or they would push each other off.
      if (why === DisconnectReason.DUPLICATE_IDENTITY) { finish('You are on stage from another page', 'Close the other page first if you want to speak from this one.'); return; }
      room = null; hush(); ui.onStage(false);
      ui.button(null);
      if (done) return;
      ui.say('wait', 'Getting you back on stage…', 'Keep this page open.');
      nextTry = Date.now() + 1000;
      pg.later(() => void tick(), 1100);
    });
    await r.connect(url, token);
    if (!ready || !pg.alive()) { await r.disconnect(); return; }
    // The microphone is the one they tested; a phone call may have taken it, then it is opened again.
    if (mic?.mediaStreamTrack.readyState !== 'live') await getMic();
    await (wantOn ? mic!.unmute() : mic!.mute()); // muted before anyone can hear it
    await r.localParticipant.publishTrack(mic!, { source: Track.Source.Microphone });
    await r.startAudio().catch(() => null);
    room = r; fails = 0;
    ui.onStage(true);
    painted();
  }
  function hush() { sounds.forEach((a) => a.remove()); sounds.clear(); }

  async function flip() {
    if (!room || busy) return;
    busy = true;
    const on = !wantOn;
    try {
      if (on && mic!.mediaStreamTrack.readyState !== 'live') await mic!.restartTrack();
      await (on ? mic!.unmute() : mic!.mute());
      wantOn = on;
      painted();
    } catch { ui.say('do', 'Your microphone did not start', 'Close any phone call, then tap Unmute again.'); }
    busy = false;
  }

  function waiting() { ui.say('wait', 'You are ready. Waiting for the live to start', 'Keep this page open. You will come on by yourself, muted.'); }
  function finish(now: string, more: string) {
    ready = false; done = true; wantOn = false;
    const r = room; room = null;
    void r?.disconnect();
    hush();
    void meter?.cleanup().catch(() => null); meter = null;
    mic?.stop(); mic = null;
    ui.level(null); ui.people([]); ui.ready(false); ui.onStage(false);
    ui.say('wait', now, more);
    ui.button('Come back on', 'go');
  }

  let looking = false;
  async function tick() {
    if (looking || !ready) return;
    looking = true;
    try {
      const r = await fetch(`${LIVE}/stage/status?slug=${SLUG}`, { signal: AbortSignal.timeout(8000) });
      const raw = await r.json(), s = raw.data ?? raw;
      if (!ready) return;
      ui.people(Array.isArray(s.people) ? s.people : []);
      alone = s.people?.length === 1;
      if (r.ok && holding !== !!s.gone) { holding = !!s.gone; painted(); }
      if (room || Date.now() < nextTry) return;
      if (!r.ok) throw new Error('status');
      // gone: the device that started it is off. Coming on stage now is what keeps the live going.
      if (!s.host && !s.gone) { waiting(); return; }
      ui.say('wait', 'Bringing you on stage…');
      await join();
    } catch {
      if (!ready || room) return;
      // Longer between tries each time: Seraphmedia allows 30 requests to speak in 10 minutes.
      nextTry = Date.now() + Math.min(5000 * ++fails, 25_000);
      ui.say('wait', navigator.onLine ? 'Still trying to bring you on…' : 'You have no network', navigator.onLine ? 'If this goes on, ask a leader to let you in.' : 'You will come on when it is back.');
    } finally { looking = false; }
  }
  pg.every(() => void tick(), 4000);
  pg.every(() => { if (ready && meter) ui.level(room && !wantOn ? null : meter.calculateVolume()); }, 120);
  pg.every(() => { if (room) void fetch('/api/stage-log.json', { method: 'POST' }).catch(() => null); }, 10_000);
  pg.on(window, 'online', () => { nextTry = 0; void tick(); });
  pg.on(document, 'visibilitychange', () => { if (!document.hidden) void tick(); });
  pg.add(() => { if (ready) { ready = false; done = true; void room?.disconnect(); room = null; hush(); mic?.stop(); void meter?.cleanup().catch(() => null); } });

  ui.say('do', `Hello, ${name}`, 'Tap Get ready. You can do this before the live starts.');
  ui.button('Get ready', 'go');

  return {
    press: () => void (room ? flip() : begin()),
    /** On purpose: gives the place up. */
    leave: () => {
      const s = seat();
      if (s.id) void guest('leave', { id: s.id, secret: s.secret }).catch(() => null);
      fresh();
      finish('You have left the stage', 'Thank you. You can come back on at any time.');
    },
    active: () => ready,
    /** The live would end if they left now. */
    last: () => !!room && holding && alone,
  };
}
