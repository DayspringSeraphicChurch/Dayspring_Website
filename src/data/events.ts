import { giving } from './site';
// 2026 church calendar. Dates are plain YYYY-MM-DD (Lagos). Add next year's events here.

export interface Speaker { name: string; role?: string }

export interface ChurchEvent {
  slug: string;
  title: string;
  /** One or more date ranges. Most events have one; the 12 Hours prayer has two. */
  dates: { start: string; end?: string; label?: string }[];
  tag: string;
  summary?: string;
  /** Theme as printed on the flyer, and its scripture. */
  theme?: string;
  scripture?: string;
  /** File name in src/assets/flyers (without .jpg). */
  flyer?: string;
  speakers?: Speaker[];
  /** Session times, e.g. [{ label: 'Fri 3 Apr', time: '5:00 PM' }] */
  times?: { label: string; time: string }[];
  venue?: string;
  register?: { href: string; note?: string };
  /** Giving for this event: a bank account (and the online/foreign option). */
  give?: { bank: string; number: string; name: string; label: string; online?: string };
  notes?: string[];
  /** Sermon label on YouTube whose videos belong to this event (shown as "Watch the messages"). */
  sermonLabel?: string;
  /** Optional link elsewhere on the site instead of the event page. */
  href?: string;
}

const LAIBUGA = 'Laibuga House, Ilesha Garage, Akure, Ondo State';
const SAM: Speaker = { name: 'Pastor Sam Makanju', role: 'Lead Pastor' };
const TIFE: Speaker = { name: 'Pastor ‘Tife Makanju', role: 'Associate Pastor' };

export const events: ChurchEvent[] = [
  { slug: 'workers-retreat-2026', title: "Workers' Retreat", dates: [{ start: '2026-02-07' }], tag: 'Workers' },
  {
    slug: 'family-hangout-2026',
    title: 'Family Hangout',
    dates: [{ start: '2026-02-28' }],
    tag: 'Family',
    summary: 'An afternoon of fun, games, food and drinks for the whole church family — godly share, godly love.',
    flyer: 'family-hangout-2026',
    times: [{ label: 'Sat 28 Feb', time: '3:00 PM' }],
    notes: ['Lots of fun, lots of games, lots of food and drinks. Do not miss this!'],
  },
  {
    slug: 'faith-life-conference-2026',
    title: 'Faith Life Conference',
    dates: [{ start: '2026-04-03', end: '2026-04-05' }],
    tag: 'Conference',
    theme: 'The Testimony of Christ',
    flyer: 'faith-life-conference-2026',
    speakers: [SAM, TIFE, { name: 'Pastor Collins Ademakinwa', role: 'Associate Pastor' }],
    times: [{ label: 'Fri 3 Apr', time: '5:00 PM' }, { label: 'Sat 4 Apr', time: '9:00 AM' }, { label: 'Sun 5 Apr', time: '8:00 AM' }],
    venue: LAIBUGA,
    register: { href: 'https://formurl.com/to/FaithLifeConference2026', note: 'Registration is free but compulsory.' },
  },
  {
    slug: 'when-mothers-pray-2026',
    title: 'When Mothers Pray',
    dates: [{ start: '2026-05-23' }],
    tag: 'Prayer',
    theme: 'My Seeds Shall Be Mighty',
    scripture: 'Psalm 112:2',
    flyer: 'when-mothers-pray-2026',
    speakers: [TIFE],
    times: [{ label: 'Sat 23 May', time: '9:00 AM' }],
    venue: LAIBUGA,
  },
  { slug: 'childrens-sunday-2026', title: "Children's Sunday", dates: [{ start: '2026-05-24' }], tag: 'Children', href: '/ministries/children/' },
  {
    slug: 'gap-convention-2026',
    title: 'GAP Convention',
    summary: 'God of All Possibilities Convention — celebrating 6 years of God’s faithfulness.',
    dates: [{ start: '2026-05-29', end: '2026-05-31' }],
    tag: 'Convention',
    theme: 'Strength to Strength',
    scripture: 'Psalm 84:7',
    flyer: 'gap-convention-2026',
    speakers: [{ name: 'Pastor Sola Ajewole', role: 'Guest Minister' }, { name: 'Pastor Sam Makanju', role: 'Host' }, { name: 'Min. IfeBusola', role: 'Music Minister' }],
    venue: LAIBUGA,
  },
  {
    slug: '12-hours-prayer-charge-2026',
    title: '12 Hours Prayer Charge',
    dates: [{ start: '2026-06-12' }, { start: '2026-10-01' }],
    tag: 'Prayer',
  },
  {
    slug: 'men-of-valour-2026',
    title: 'Men of Valour Prayer Conference',
    dates: [{ start: '2026-07-17', end: '2026-07-18' }],
    tag: 'Men',
    flyer: 'men-of-valour-2026',
    speakers: [SAM],
    times: [{ label: 'Fri 17 Jul', time: '5:00 PM' }, { label: 'Sat 18 Jul', time: '9:00 AM' }],
    venue: 'Laibuga House, Ilesha Garage, Akure',
  },
  {
    slug: 'couples-hangout-2026',
    title: "Couples' Hangout",
    dates: [{ start: '2026-08-15' }],
    tag: 'Couples',
    theme: 'A Beautiful Moment of Refreshing',
    flyer: 'couples-hangout-2026',
    speakers: [{ name: 'Dr. Oyewole Olusanya', role: 'Guest Minister' }, { name: 'Pastor Sam Makanju', role: 'Host' }],
    times: [{ label: 'Sat 15 Aug', time: '9:00 AM prompt' }],
    venue: 'Bamboo Park, along Agbogbo, Akure',
    notes: ['Dress code: matching outfit with your spouse.'],
  },
  { slug: 'international-sisters-conference-2026', title: "International Sisters' Conference", dates: [{ start: '2026-09-11', end: '2026-09-12' }], tag: 'Women' },
  {
    slug: 'singles-conference-2026',
    title: 'Singles Conference',
    dates: [{ start: '2026-10-17' }],
    tag: 'Singles',
    theme: 'Singles Without Singe',
    flyer: 'singles-conference-2026',
    speakers: [SAM],
    times: [{ label: 'Sat 17 Oct', time: '11:00 AM' }],
    venue: LAIBUGA,
    sermonLabel: 'Singles Conference',
  },
  {
    slug: 'camp-nehemiah-2026',
    title: 'Camp Nehemiah',
    summary: 'Our annual camp meeting.',
    dates: [{ start: '2026-11-04', end: '2026-11-07' }],
    tag: 'Camp',
    theme: 'Rooted and Built Up',
    flyer: 'camp-nehemiah-2026',
    speakers: [{ name: 'Prophet Abraham Adebayo' }, SAM, TIFE],
    venue: LAIBUGA,
    register: { href: 'https://bit.ly/CampNehemiah26' },
    give: { ...giving.camp, label: 'Giving & partnership', online: giving.foreign },
    sermonLabel: 'Camp Nehemiah 2026',
  },
  { slug: 'christmas-outreach-2026', title: 'Christmas Outreach Program', dates: [{ start: '2026-12-04', end: '2026-12-05' }], tag: 'Outreach' },
  { slug: 'christmas-carol-2026', title: 'Christmas Carol', dates: [{ start: '2026-12-20' }], tag: 'Christmas' },
  { slug: 'reboot-2026', title: 'Reboot', dates: [{ start: '2026-12-23', end: '2026-12-31' }], tag: 'Year-end' },
];

/** Where an event links to: its own page unless it lives elsewhere on the site. */
export const eventUrl = (e: ChurchEvent) => e.href ?? `/events/${e.slug}/`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const parts = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return { y, m: m - 1, day };
};

/** "Feb 7", "Apr 3–5", "Feb 28 – Mar 1" */
export function formatRange(start: string, end?: string) {
  const a = parts(start);
  if (!end || end === start) return `${MONTHS[a.m]} ${a.day}`;
  const b = parts(end);
  return a.m === b.m ? `${MONTHS[a.m]} ${a.day}–${b.day}` : `${MONTHS[a.m]} ${a.day} – ${MONTHS[b.m]} ${b.day}`;
}

/** All date ranges of an event as text, e.g. "Jun 12 & Oct 1". */
export function formatEventDates(e: ChurchEvent) {
  return e.dates.map((d) => formatRange(d.start, d.end)).join(' & ');
}

export const firstDate = (e: ChurchEvent) => e.dates[0].start;
export const lastDate = (e: ChurchEvent) => {
  const d = e.dates[e.dates.length - 1];
  return d.end ?? d.start;
};
export const monthIndex = (iso: string) => parts(iso).m;
export const monthName = (i: number) => MONTHS_LONG[i];
export const monthShort = (iso: string) => MONTHS[parts(iso).m];
export const dayOf = (iso: string) => parts(iso).day;

export const sortedEvents = [...events].sort((a, b) => firstDate(a).localeCompare(firstDate(b)));

/** Events not yet finished on a given Lagos date (YYYY-MM-DD). */
export function upcoming(todayIso: string) {
  return sortedEvents.filter((e) => e.dates.some((d) => (d.end ?? d.start) >= todayIso));
}
