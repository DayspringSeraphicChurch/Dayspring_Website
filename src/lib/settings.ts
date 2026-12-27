// CMS stage 1 — site settings & SEO from the database (Admin → Site settings).
// The defaults live in src/data/site.ts. On each server render we load the saved settings
// (at most once a minute) and apply them onto those same shared objects, so every page and
// component that imports them shows the latest values without needing its own database call.
// Server only.
import { site, services, branches, announcement, giving, dailyPrayer, seo, geo, nav, drawer, menuOptions, liveChat, audioStats, celebrations } from '../data/site';
import { courses, courseDefaults, som, somDefaults, type Course } from '../data/learn';
import { goals } from '../data/vision';
import { events, sortedEvents, firstDate, type ChurchEvent } from '../data/events';

export interface PageSeo { title: string; description: string; og_image: string; noindex: boolean }

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
// What each settings group edits, and its untouched defaults (so clearing a field restores the default).
const objects = {
  general: { target: site as Record<string, unknown>, keys: ['name', 'shortName', 'tagline', 'description', 'pastor'] },
  contact: { target: site.contact as Record<string, unknown>, keys: ['phones', 'email', 'email2', 'whatsapp'] },
  socials: { target: site.socials as Record<string, unknown>, keys: ['youtube', 'facebook', 'instagram', 'telegram'] },
  announcement: { target: announcement as Record<string, unknown>, keys: ['show', 'label', 'text', 'href', 'cta'] },
  giving: { target: giving as Record<string, unknown>, keys: ['naira', 'foreign', 'purposes', 'currencies', 'crypto', 'bank', 'camp'] },
  daily_prayer: { target: dailyPrayer as Record<string, unknown>, keys: ['name', 'tagline', 'start', 'end', 'when'] },
  seo: { target: seo as Record<string, unknown>, keys: Object.keys(seo) },
  geo: { target: geo as Record<string, unknown>, keys: Object.keys(geo) },
  menu_options: { target: menuOptions as Record<string, unknown>, keys: Object.keys(menuOptions) },
  live_chat: { target: liveChat as Record<string, unknown>, keys: ['clear_after', 'team_clear_after'] },
  audio_stats: { target: audioStats as Record<string, unknown>, keys: ['show_public'] },
  celebrations: { target: celebrations as Record<string, unknown>, keys: Object.keys(celebrations) },
} as const;
const arrays = { services: services as unknown as unknown[], branches: branches as unknown as unknown[], nav: nav as unknown[], drawer: drawer as unknown[] };
const defaults = {
  objects: Object.fromEntries(Object.entries(objects).map(([k, o]) => [k, clone(Object.fromEntries(o.keys.map((key) => [key, o.target[key]])))])),
  arrays: Object.fromEntries(Object.entries(arrays).map(([k, a]) => [k, clone(a)])),
  phone: site.contact.phone, phoneDisplay: site.contact.phoneDisplay,
};

/** The built-in values (src/data/site.ts) before any saved settings — shown in Admin as the defaults. */
export const settingsDefaults = () => clone({ ...defaults.objects, ...defaults.arrays });

let cache: { at: number; rows: { key: string; value: unknown }[]; pages: Map<string, PageSeo>; content: Map<string, unknown> } | null = null;

const goalDefaults = clone(goals);

// ── Courses (Admin → Page content → Learn: <course>) ──
function applyCourses(saved: Map<string, unknown>) {
  const list = clone(courseDefaults) as Course[];
  for (const c of list) {
    const text = ((saved.get(`course-${c.slug}`) ?? {}) as { text?: Record<string, unknown> }).text ?? {};
    const str = (k: string) => (typeof text[k] === 'string' && (text[k] as string).trim() ? (text[k] as string).trim() : undefined);
    const arr = <T,>(k: string) => (Array.isArray(text[k]) && (text[k] as unknown[]).length ? (text[k] as T[]) : undefined);
    c.title = str('main.title') ?? c.title;
    c.short = str('main.short') ?? c.short;
    c.forWho = str('main.forWho') ?? c.forWho;
    c.intro = str('main.intro') ?? c.intro;
    c.outcomes = arr<{ text: string }>('main.outcomes')?.map((o) => o.text).filter(Boolean) ?? c.outcomes;
    c.facts = arr<{ label: string; value: string }>('facts.items') ?? c.facts;
    c.modulesTitle = str('modules.title') ?? c.modulesTitle;
    c.modules = arr<{ title: string; text: string; tag?: string }>('modules.items')?.map((m) => ({ title: m.title, text: m.text, ...(m.tag ? { tag: m.tag } : {}) })) ?? c.modules;
  }
  courses.splice(0, courses.length, ...list);

  // Vision 2030 goal wording (Admin → Page content → Vision 2030 → Wording of each goal)
  const vt = ((saved.get('vision2030') ?? {}) as { text?: Record<string, unknown> }).text ?? {};
  const vs = (k: string) => (typeof vt[k] === 'string' && (vt[k] as string).trim() ? (vt[k] as string).trim() : undefined);
  goals.forEach((g, i) => {
    const d = goalDefaults[i];
    g.line = vs(`goalText.${d.key}Line`) ?? d.line;
    g.label = vs(`goalText.${d.key}Label`) ?? d.label;
    g.short = vs(`goalText.${d.key}Short`) ?? d.short;
  });

  // School of Ministry details (Admin → Page content → School of Ministry)
  const t = ((saved.get('som') ?? {}) as { text?: Record<string, unknown> }).text ?? {};
  const str = (k: string) => (typeof t[k] === 'string' && (t[k] as string).trim() ? (t[k] as string).trim() : undefined);
  const d = clone(somDefaults);
  Object.assign(som, d, {
    admissionsOpen: str('intake.open') ? str('intake.open') === 'yes' : d.admissionsOpen,
    session: str('intake.session') ?? d.session,
    duration: str('intake.duration') ?? d.duration,
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(str('intake.startDate') ?? '') ? str('intake.startDate')! : d.startDate,
    study: {
      physical: { ...d.study.physical, where: str('physical.where') ?? d.study.physical.where, when: str('physical.when') ?? d.study.physical.when, fee: str('physical.fee') ?? d.study.physical.fee },
      online: { ...d.study.online, where: str('online.where') ?? d.study.online.where, when: str('online.when') ?? d.study.online.when, fee: str('online.fee') ?? d.study.online.fee },
    },
    requirements: Array.isArray(t['requirements.items']) && (t['requirements.items'] as unknown[]).length ? (t['requirements.items'] as { text: string }[]).map((r) => r.text).filter(Boolean) : d.requirements,
    faculty: Array.isArray(t['faculty.items']) && (t['faculty.items'] as unknown[]).length
      ? (t['faculty.items'] as { name: string; role: string; photo: string; bio: string }[]).filter((f) => f.name).map((f) => {
          const was = d.faculty.find((x) => x.name === f.name);
          return { name: f.name, role: f.role, bio: f.bio, photo: (f.photo || was?.photo || '') as 'sam' | 'tife' };
        })
      : d.faculty,
  });
}

// ── Events (Admin → Events) ──
const eventDefaults: ChurchEvent[] = clone(events);
/** The events built into the site (src/data/events.ts), before any saved changes. */
export const builtInEvents = () => clone(eventDefaults);
type EventRow = { slug: string; data: Partial<ChurchEvent>; hidden: boolean };
const okEvent = (e: Partial<ChurchEvent>): e is ChurchEvent =>
  typeof e.title === 'string' && !!e.title.trim() && Array.isArray(e.dates) && e.dates.length > 0 && e.dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d?.start ?? ''));
function applyEvents(rows: EventRow[]) {
  const list = clone(eventDefaults);
  for (const r of rows) {
    const i = list.findIndex((e) => e.slug === r.slug);
    if (r.hidden) { if (i >= 0) list.splice(i, 1); continue; }
    const ev = { ...r.data, slug: r.slug, tag: r.data.tag || 'Event' };
    if (!okEvent(ev)) continue;
    if (i >= 0) list[i] = ev; else list.push(ev);
  }
  events.splice(0, events.length, ...list);
  sortedEvents.splice(0, sortedEvents.length, ...[...list].sort((a, b) => firstDate(a).localeCompare(firstDate(b))));
}
let inflight: Promise<void> | null = null;
const TTL = 60_000;

/** Read from the database with the public key (2.5 s timeout). Server only. */
export async function rest<T>(path: string): Promise<T | null> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: ctl.signal });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

function apply(rows: { key: string; value: unknown }[]) {
  // Back to defaults first, then lay the saved values over them.
  for (const [k, o] of Object.entries(objects)) Object.assign(o.target, clone(defaults.objects[k]));
  for (const [k, a] of Object.entries(arrays)) a.splice(0, a.length, ...clone(defaults.arrays[k] as unknown[]));
  site.contact.phone = defaults.phone; site.contact.phoneDisplay = defaults.phoneDisplay;

  for (const { key, value } of rows) {
    if (key in arrays && Array.isArray(value) && value.length) {
      const a = arrays[key as keyof typeof arrays];
      a.splice(0, a.length, ...value);
    } else if (key in objects && value && typeof value === 'object' && !Array.isArray(value)) {
      const o = objects[key as keyof typeof objects];
      for (const [f, v] of Object.entries(value as Record<string, unknown>)) {
        if (!(o.keys as readonly string[]).includes(f)) continue;
        if (v === '' || v === null || v === undefined) continue; // empty = keep the default
        if (Array.isArray(v) && !v.length) continue;
        o.target[f] = v;
      }
    }
  }
  // The first phone is the main line used for Call buttons and Google.
  const first = site.contact.phones[0];
  if (first) { site.contact.phone = first.tel; site.contact.phoneDisplay = first.display; }
}

/** Load (at most once a minute) and apply the saved settings. Safe to call on every request. */
export async function loadSettings(): Promise<void> {
  if (cache && Date.now() - cache.at < TTL) return;
  if (inflight) return inflight;
  inflight = (async () => {
    const [rows, pages, content, eventRows] = await Promise.all([
      rest<{ key: string; value: unknown }[]>('site_settings?select=key,value'),
      rest<(PageSeo & { path: string })[]>('page_seo?select=path,title,description,og_image,noindex'),
      rest<{ page: string; value: unknown }[]>('page_content?select=page,value'),
      rest<EventRow[]>('church_events?select=slug,data,hidden'),
    ]);
    // If the database can't be reached, keep whatever we had (or the defaults).
    if (rows) apply(rows);
    if (eventRows) applyEvents(eventRows);
    if (content) applyCourses(new Map(content.map((c) => [c.page, c.value])));
    cache = {
      at: Date.now(),
      rows: rows ?? cache?.rows ?? [],
      pages: pages ? new Map(pages.map((p) => [normal(p.path), p])) : cache?.pages ?? new Map(),
      content: content ? new Map(content.map((c) => [c.page, c.value])) : cache?.content ?? new Map(),
    };
  })().finally(() => { inflight = null; });
  return inflight;
}

const normal = (p: string) => (p.replace(/\/+$/, '') || '/').toLowerCase();

/** Title/description/image overrides for one page, if an admin set any. */
export function pageSeo(path: string): PageSeo | undefined {
  return cache?.pages.get(normal(path));
}

/** Saved Admin → Page content for one page (see src/lib/content.ts). */
export function savedPage(id: string): unknown {
  return cache?.content.get(id);
}
