// Weekly announcements: the shape the AI sorts pasted text into, the instructions it gets, and a
// cleaner that makes whatever comes back safe to save and show. Used by the server route, the
// admin editor and the public page, so all three agree on one shape.

export const KINDS = ['events', 'services', 'prayer', 'giving', 'celebrations', 'education', 'departments', 'welfare', 'notices'] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  events: 'Events & programmes',
  services: 'Services & worship',
  prayer: 'Prayer & fasting',
  giving: 'Giving & projects',
  celebrations: 'Celebrations',
  education: 'Classes & training',
  departments: 'Units & departments',
  welfare: 'Welfare & care',
  notices: 'Notices',
};

export const KIND_ICON: Record<Kind, string> = {
  events: '📅', services: '⛪', prayer: '🙏', giving: '💛', celebrations: '🎉', education: '📖', departments: '👥', welfare: '🤝', notices: '📌',
};

export interface Item {
  title: string;
  details: string;
  date: string; // YYYY-MM-DD or ''
  end_date: string; // YYYY-MM-DD or ''
  time: string; // HH:MM (24h) or ''
  venue: string;
  contact: string; // name and/or phone, as given
  link: string; // http(s) link, as given
}
export interface Section { kind: Kind; heading: string; items: Item[] }
export interface Bulletin { title: string; for_date: string; show_until: string; sections: Section[]; notes?: string }

const itemSchema = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Short headline, Title Case, max ~70 characters.' },
    details: { type: 'STRING', description: 'The announcement in clear sentences. Keep every fact (amounts, names, account numbers, requirements). Plain text; new lines allowed.' },
    date: { type: 'STRING', description: 'YYYY-MM-DD if the announcement is about a specific day, else empty.' },
    end_date: { type: 'STRING', description: 'YYYY-MM-DD last day if it runs over several days, else empty.' },
    time: { type: 'STRING', description: 'Start time HH:MM in 24-hour Lagos time, else empty.' },
    venue: { type: 'STRING' },
    contact: { type: 'STRING', description: 'Who to contact and their phone number exactly as written, else empty.' },
    link: { type: 'STRING', description: 'A web link exactly as written, else empty.' },
  },
  required: ['title', 'details', 'date', 'end_date', 'time', 'venue', 'contact', 'link'],
};

export const bulletinSchema = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'e.g. "Announcements for Sunday, 6 December 2026"' },
    show_until: { type: 'STRING', description: 'YYYY-MM-DD: the day after the last dated item, or 7 days after the reference date, whichever is later (max 60 days).' },
    notes: { type: 'STRING', description: 'Anything the media team should check (unclear dates, missing times, possible typos in numbers). Empty if none.' },
    sections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: { type: 'STRING', enum: [...KINDS] },
          heading: { type: 'STRING', description: 'Section heading shown on the website.' },
          items: { type: 'ARRAY', items: itemSchema },
        },
        required: ['kind', 'heading', 'items'],
      },
    },
  },
  required: ['title', 'show_until', 'notes', 'sections'],
};

export function arrangePrompt(refDate: string, weekday: string) {
  return `You are the editor for Dayspring Seraphic Church (Cherubim & Seraphim), Akure, Nigeria. Above is the raw text of the church's announcements as the media team pasted it (often copied from WhatsApp, a bulletin or a photo of a sheet).

Turn it into a clean, well-organised bulletin for the church website.

Reference date: ${refDate} (${weekday}). These are the announcements for that service/week. Work out real dates from words like "this Friday", "next Sunday", "on the 12th" relative to it. Times are Lagos time.

Rules:
- Split it into separate announcements: one item per distinct notice. Never merge two different programmes into one item.
- Group the items into sections. Use these kinds: events (special programmes, conferences, outings), services (service times/changes, Holy Communion, thanksgiving services), prayer (vigils, fasting, prayer meetings), giving (offerings, projects, levies, pledges, bank details), celebrations (birthdays, weddings, child dedications, anniversaries, congratulations), education (Foundational/Discipleship class, School of Ministry, Bible study, trainings), departments (choir, ushers, youth, women, men, children, unit meetings), welfare (visits, sick, bereavement, condolences, help), notices (anything else). Only create sections that have items. Order sections by importance: events and services first, notices last. Within a section, order dated items by date.
- Keep the church's meaning and every fact exactly: names, titles (Pastor, Prophet, Evangelist, Sister/Brother, Mummy/Daddy), amounts in Naira, account numbers, phone numbers, venues. Never invent a date, time, venue, amount or person. If something is unclear, leave that field empty and mention it in notes.
- Write clearly: fix obvious typos and spacing, turn ALL CAPS into normal sentence case (keep proper names capitalised), remove emojis, hashtags, forwarded-message clutter and repeated greetings ("Good morning saints", "Shalom"). Keep scripture references.
- Headlines: short and specific ("Holy Communion Service", "Choir Rehearsal", "Building Project Levy"), not "Announcement 1".
- Do not include the weekly regular programmes (Sunday service, Tuesday prayer meeting, Thursday Bible study, daily NMNM (New Morning New Mercy) prayer) unless something about them changes this week.
- If the text is not church announcements at all, return no sections and explain in notes.`;
}

const s = (v: unknown, max = 2000) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const ymd = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : '');
const hm = (v: unknown) => {
  const m = String(v ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
};
const url = (v: unknown) => (/^https?:\/\/\S+$/i.test(String(v ?? '').trim()) ? String(v).trim().slice(0, 500) : '');

export function addDays(day: string, n: number) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Make an AI (or edited) bulletin safe: known kinds, valid dates/times, sensible lengths. */
export function cleanBulletin(raw: unknown, refDate: string): Bulletin {
  const b = (raw ?? {}) as Record<string, unknown>;
  const sections: Section[] = [];
  for (const sec of Array.isArray(b.sections) ? b.sections : []) {
    const r = (sec ?? {}) as Record<string, unknown>;
    const kind = (KINDS as readonly string[]).includes(String(r.kind)) ? (r.kind as Kind) : 'notices';
    const items: Item[] = [];
    for (const it of Array.isArray(r.items) ? r.items : []) {
      const x = (it ?? {}) as Record<string, unknown>;
      const item: Item = {
        title: s(x.title, 140),
        details: s(x.details, 3000),
        date: ymd(x.date),
        end_date: ymd(x.end_date),
        time: hm(x.time),
        venue: s(x.venue, 200),
        contact: s(x.contact, 200),
        link: url(x.link),
      };
      if (item.end_date && (!item.date || item.end_date <= item.date)) item.end_date = '';
      if (item.title || item.details) items.push(item);
    }
    if (items.length) sections.push({ kind, heading: s(r.heading, 80) || KIND_LABEL[kind], items });
  }
  // Show until: as asked, but never before the last dated item, and at most 60 days ahead.
  let last = addDays(refDate, 7);
  for (const sec of sections) for (const it of sec.items) { const d = it.end_date || it.date; if (d && addDays(d, 1) > last) last = addDays(d, 1); }
  let until = ymd(b.show_until) || last;
  if (until < last) until = last;
  if (until > addDays(refDate, 60)) until = addDays(refDate, 60);
  return { title: s(b.title, 160) || 'Announcements', for_date: refDate, show_until: until, sections, notes: s(b.notes, 1500) };
}
