// 2026 church calendar. Dates are plain YYYY-MM-DD (Lagos). Add next year's events here.

export interface ChurchEvent {
  slug: string;
  title: string;
  /** One or more date ranges. Most events have one; the 12 Hours prayer has two. */
  dates: { start: string; end?: string; label?: string }[];
  tag: string;
  summary?: string;
  href?: string;
}

export const events: ChurchEvent[] = [
  { slug: 'workers-retreat-2026', title: "Workers' Retreat", dates: [{ start: '2026-02-07' }], tag: 'Workers' },
  {
    slug: 'family-weekend-2026',
    title: 'Family Weekend',
    dates: [
      { start: '2026-02-28', label: 'Family Hangout' },
      { start: '2026-03-01', label: 'Family Sunday' },
    ],
    tag: 'Family',
  },
  { slug: 'faith-life-conference-2026', title: 'Faith Life Conference', dates: [{ start: '2026-04-03', end: '2026-04-05' }], tag: 'Conference' },
  { slug: 'when-mothers-pray-2026', title: 'When Mothers Pray', dates: [{ start: '2026-05-23' }], tag: 'Prayer' },
  { slug: 'childrens-sunday-2026', title: "Children's Sunday", dates: [{ start: '2026-05-24' }], tag: 'Children', href: '/ministries/children/' },
  {
    slug: 'gap-convention-2026',
    title: 'GAP Convention',
    summary: 'God of All Possibilities Convention',
    dates: [{ start: '2026-05-29', end: '2026-05-31' }],
    tag: 'Convention',
    href: '/GOAP.2025/GOP.2026.html',
  },
  {
    slug: '12-hours-prayer-charge-2026',
    title: '12 Hours Prayer Charge',
    dates: [{ start: '2026-06-12' }, { start: '2026-10-01' }],
    tag: 'Prayer',
  },
  { slug: 'men-of-valor-2026', title: 'Men of Valor Prayer Conference', dates: [{ start: '2026-07-18' }], tag: 'Men' },
  { slug: 'couples-hangout-2026', title: "Couples' Hangout", dates: [{ start: '2026-08-15' }], tag: 'Couples' },
  { slug: 'international-sisters-conference-2026', title: "International Sisters' Conference", dates: [{ start: '2026-09-11', end: '2026-09-12' }], tag: 'Women' },
  { slug: 'camp-nehemiah-2026', title: 'Camp Nehemiah', summary: 'Annual camp meeting', dates: [{ start: '2026-11-03', end: '2026-11-07' }], tag: 'Camp', href: '/Camp-Nehemiah26/' },
  { slug: 'christmas-outreach-2026', title: 'Christmas Outreach Program', dates: [{ start: '2026-12-04', end: '2026-12-05' }], tag: 'Outreach' },
  { slug: 'christmas-carol-2026', title: 'Christmas Carol', dates: [{ start: '2026-12-20' }], tag: 'Christmas' },
  { slug: 'reboot-2026', title: 'Reboot', dates: [{ start: '2026-12-23', end: '2026-12-31' }], tag: 'Year-end' },
];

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
