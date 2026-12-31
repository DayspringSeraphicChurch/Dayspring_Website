// Single source of truth for church facts used across the site.
// Edit here, not inside components.

export const site = {
  name: 'Dayspring Seraphic Church',
  shortName: 'Dayspring',
  tagline: 'Heralds of the New Dawn',
  description:
    'Dayspring Seraphic Church is a Christ-centred Cherubim & Seraphim church in Akure, Ondo State. Join us for worship, the Word, prayer and a welcoming church family.',
  url: 'https://www.dayspringsc.org',
  timezone: 'Africa/Lagos',
  pastor: 'Pastor Sam Makanju',
  contact: {
    // Church lines (first one is the main number used for "Call" buttons and Google).
    phones: [
      { tel: '+2348127681056', display: '+234 812 768 1056' },
      { tel: '+2348051487579', display: '+234 805 148 7579' },
      { tel: '+2348161209891', display: '+234 816 120 9891' },
    ],
    phone: '+2348127681056',
    phoneDisplay: '+234 812 768 1056',
    // `email` is used for the "Send an email" button; both are shown wherever the contact details are listed.
    email: 'dayspringingseraphs@gmail.com',
    email2: 'info@dayspringsc.org',
    whatsapp: '+2348127681056',
  },
  socials: {
    youtube: 'https://www.youtube.com/@DayspringSeraphicChurch',
    facebook: 'https://facebook.com/DayspringSC/',
    instagram: 'https://instagram.com/dayspringseraphicchurch/',
    telegram: 'https://t.me/dayspringSC',
  },
  youtubeChannelId: 'UCy9-3ajCGzP9bekDEJA5HeA',
  /** Live audio on Seraphmedia (free C&S audio streaming). */
  seraph: {
    slug: 'p-2a039723e4',
    embed: 'https://www.seraphmedia.com.ng/embed/live/p-2a039723e4',
    /** The live audio itself (what Seraphmedia's own player plays). Our player on /live/ uses it. */
    stream: 'https://live.seraphmedia.com.ng/p-2a039723e4',
    page: 'https://www.seraphmedia.com.ng/live/c/p-2a039723e4',
    profile: 'https://www.seraphmedia.com.ng/u/dayspringseraphicchurch/live',
    /** Every Seraphmedia stream key we broadcast on. Live alerts, the player, listener counts and replays
     *  cover all of them; whichever is on air is the one the website plays. Add a key here (or in the
     *  Vercel variable SERAPHMEDIA_KEYS, comma-separated) and nothing else needs changing. */
    keys: ['p-2a039723e4', 'dayspring-seraphic-church'] as string[],
    /** The channel "Go live" in the admin broadcasts on. The shared live chat
     *  is this channel's too. SERAPHMEDIA_CONTROL_KEY and SERAPHMEDIA_CHAT_KEY must be made on this one. */
    control: 'dayspring-seraphic-church',
  },
  /** Joins the live voice/video chat in the Telegram group directly. */
  telegramLive: 'https://t.me/dayspringSC?videochat',
};

/** Weekday audio-only prayer stream (Africa/Lagos). days: 1 = Monday … 5 = Friday. */
export const dailyPrayer = { name: 'NMNM (New Morning New Mercy)', tagline: 'A Daily Contact', start: '06:00', end: '06:30', days: [1, 2, 3, 4, 5], when: 'Monday – Friday' };

/** day: 0 = Sunday … 6 = Saturday. Times are Africa/Lagos (WAT). */
export const services = [
  { id: 'sunday', name: 'Victory Service', short: 'Victory Service', day: 0, dayName: 'Sunday', start: '08:00', durationMins: 240, note: 'Pre-service prayer from 7:45 AM' },
  { id: 'tuesday', name: 'Prayer Meeting', short: 'Prayer Meeting', day: 2, dayName: 'Tuesday', start: '17:00', durationMins: 120 },
  { id: 'thursday', name: 'Bible Study', short: 'Bible Study', day: 4, dayName: 'Thursday', start: '17:00', durationMins: 120 },
] as const;

export const branches = [
  {
    name: 'Laibuga House',
    address: 'Laibuga House, Ilesha Garage, Akure South, Ondo State',
    mapsQuery: 'Laibuga House, Ilesha Garage, Akure, Ondo State, Nigeria',
    // The church's exact pin (shared from Google Maps). Used for every "Get directions" button.
    pin: 'https://goo.gl/maps/xQXtTrJnf2Q8YpeH7',
    // Exact spot of that pin, for the map shown on the website.
    coords: '7.273015,5.165366',
  },
  {
    name: 'Oke-Aro',
    address: '13/13 Building, opposite Omoluorogbo Grammar School, Akure, Ondo State',
    mapsQuery: 'Omoluorogbo Grammar School, Akure, Ondo State, Nigeria',
  },
];

export interface NavItem { label: string; href: string; external?: boolean; children?: NavItem[] }

/** Top bar — mirrors Sonship: About Us ▾, Ministries ▾, Sermons ▾, Calendar, Special Events ▾ (+ Give button). */
export const nav: NavItem[] = [
  {
    label: 'About Us',
    href: '/about/',
    children: [
      { label: 'About Us', href: '/about/' },
      { label: 'What to Expect', href: '/visit/' },
      { label: 'Plan Your Visit', href: '/plan-a-visit/' },
      { label: 'First time here? Welcome card', href: '/welcome/' },
      { label: 'Mission & Vision', href: '/about/mission-vision/' },
      { label: 'Vision 2030', href: '/vision-2030/' },
      { label: 'Report souls won', href: '/vision-2030/report/' },
      { label: 'Our Pledge', href: '/about/pledge/' },
      { label: 'Our History', href: '/about/history/' },
      { label: 'Statement of Faith', href: '/about/statement-of-faith/' },
      { label: 'Leadership', href: '/about/leadership/' },
      { label: 'Announcements', href: '/announcements/' },
      { label: 'Contact Us', href: '/contact/' },
    ],
  },
  {
    label: 'Ministries',
    href: '/ministries/',
    children: [
      { label: "Children's Church", href: '/ministries/children/' },
      { label: 'Prayer Meeting', href: '/ministries/#prayer' },
      { label: 'Bible Study', href: '/ministries/#bible-study' },
    ],
  },
  {
    label: 'Sermons',
    href: '/sermons/',
    children: [
      { label: 'All Sermons', href: '/sermons/' },
      { label: 'Live — Watch & Listen', href: '/live/' },
      { label: 'Audio Library', href: '/sermons/audio/' },
      { label: 'From the Pastor’s Desk', href: '/pastors-desk/' },
      { label: 'Sermon Discussions', href: '/sermon-discussions/' },
      { label: 'Older Messages (Telegram)', href: 'https://t.me/dayspringSC', external: true },
      { label: 'Power For Exploit (Book)', href: '/power-for-exploit/' },
      { label: 'Testimonies', href: '/testimonies/' },
    ],
  },
  {
    label: 'Learn',
    href: '/learn/',
    children: [
      { label: 'Daily Devotional', href: '/learn/devotional/' },
      { label: 'Foundational Class', href: '/learn/foundational-class/' },
      { label: 'Discipleship Class', href: '/learn/discipleship-class/' },
      { label: 'Dayspring School of Ministry', href: '/learn/school-of-ministry/' },
      { label: 'Student portal (sign in)', href: '/learn/portal/' },
    ],
  },
  { label: 'Calendar', href: '/calendar/' },
  {
    label: 'Special Events',
    href: '/events/',
    children: [
      { label: 'All Special Events', href: '/events/' },
      { label: 'Camp Nehemiah', href: '/events/camp-nehemiah-2026/' },
      { label: 'GAP Convention', href: '/events/gap-convention-2026/' },
      { label: 'Faith Life Conference', href: '/events/faith-life-conference-2026/' },
      { label: 'Singles Conference', href: '/events/singles-conference-2026/' },
    ],
  },
];

export const giveHref = '/give/';

/** Top-menu options (Admin → Menu). autoEvents: fill the Special Events dropdown with the next events. */
export const menuOptions = { autoEvents: true, autoEventsCount: 4 };
/** Icons the phone menu can show (drawn in Header.astro). */
export const drawerIconNames = ['home', 'live', 'give', 'calendar', 'star', 'pray', 'spark', 'play', 'audio', 'pen', 'chat', 'book', 'seed', 'steps', 'cap', 'user', 'target', 'soul'] as const;

/** Online giving (Axra) — used until the church's own Paystack account is set up. */
export const giving = {
  naira: 'https://pay.useaxra.com/church/dayspring-seraphic-churc-naira',
  foreign: 'https://pay.useaxra.com/church/dayspring-seraphic-church',
  purposes: ['Tithe', 'Offering', 'Evangelism', 'Vision 2030'],
  currencies: ['Dollar', 'Pounds', 'Euro', 'Rands', 'Franc', 'Shillings'],
  crypto: ['USDC', 'USDT'],
  /** Bank transfer (Naira). */
  bank: { bank: 'Providus Bank', number: '1307917459', name: 'Dayspring Seraphic Church', for: 'Offerings & partnership' },
  /** Camp Nehemiah giving & partnership. */
  camp: { bank: 'Globus Bank', number: '1000472206', name: 'Dayspring Seraphic Church Worldwide', for: 'Camp Nehemiah giving & partnership' },
};

/** Thin strip under the top bar. Set to null to hide it. */
/** The "New here?" bar under the menu. show: false hides it (Admin → Site settings). */
export const announcement: { show: boolean; label: string; text: string; href: string; cta: string } = {
  show: true,
  label: 'New here?',
  text: 'Join us this Sunday — Victory Service at 8:00 AM, with prayer from 7:45 AM.',
  href: '/plan-a-visit/',
  cta: 'Plan your visit',
};

/** Search engine defaults (Admin → Site settings → Search & sharing). Empty = built from the name and tagline. */
export const seo = {
  homeTitle: '',
  ogImage: '/og-image.jpg',
  keywords: 'Dayspring Seraphic Church, Cherubim and Seraphim, C&S church Akure, church in Akure, Ondo State',
  googleVerification: 'SSxb82fmyT3kVg4fMVmAtuaxKvdraHVdjSDUeKi3L9o',
};

/** Where the church is, for Google and maps (Admin → Site settings → Location). */
export const geo = { locality: 'Akure', region: 'Ondo State', country: 'NG', regionCode: 'NG-ON', placename: 'Akure, Ondo State, Nigeria' };

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function mapsUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Directions to a branch: its exact pin when we have one, otherwise a search for the address. */
export function directions(b: { mapsQuery: string; pin?: string }) {
  return b.pin || mapsUrl(b.mapsQuery);
}

/** Directions for a venue written as text (events): uses the branch pin when the venue is one of ours. */
export function venueDirections(venue: string) {
  const b = branches.find((x) => venue.toLowerCase().includes(x.name.toLowerCase()));
  return b ? directions(b) : mapsUrl(venue);
}

/** Phone & tablet menu (the slide-in drawer). Each item: label, one-line note, icon name. */
export interface DrawerItem { label: string; href: string; note?: string; icon?: string; external?: boolean }
export const drawer: { title: string; compact?: boolean; items: DrawerItem[] }[] = [
  {
    title: 'Get involved',
    items: [
      { label: 'Plan your visit', note: 'Find us in Akure — what to expect', href: '/plan-a-visit/', icon: 'home' },
      { label: 'First time here?', note: 'Fill our welcome card', href: '/welcome/', icon: 'home' },
      { label: 'Watch live', note: 'Join every service from anywhere', href: '/live/', icon: 'live' },
      { label: 'Vision 2030', note: 'Pray at 9 PM, go and give towards 2030', href: '/vision-2030/', icon: 'target' },
      { label: 'Report souls won', note: 'After evangelism, tell us who you won', href: '/vision-2030/report/', icon: 'soul' },
      { label: 'Give', note: 'Tithes, offerings & partnership', href: '/give/', icon: 'give' },
      { label: 'Calendar', note: 'Services and what’s coming up', href: '/calendar/', icon: 'calendar' },
      { label: 'Special events', note: 'Conferences, camps & gatherings', href: '/events/', icon: 'star' },
      { label: 'Need prayer?', note: 'Send a prayer request', href: '/live/#respond', icon: 'pray' },
      { label: 'Testimonies', note: 'Share what God has done', href: '/testimonies/', icon: 'spark' },
    ],
  },
  {
    title: 'Discover',
    items: [
      { label: 'Sermons', note: 'Watch the latest messages', href: '/sermons/', icon: 'play' },
      { label: 'Listen', note: 'Audio messages and prayers', href: '/sermons/audio/', icon: 'audio' },
      { label: 'From the Pastor’s Desk', note: 'Letters from Pastor Sam', href: '/pastors-desk/', icon: 'pen' },
      { label: 'Sermon discussions', note: 'Study guides for small groups', href: '/sermon-discussions/', icon: 'chat' },
      { label: 'Power For Exploit', note: 'The book by Pastor Sam Makanju', href: '/power-for-exploit/', icon: 'book' },
    ],
  },
  {
    title: 'Learn & grow',
    items: [
      { label: 'Daily Devotional', note: 'A fresh word for each day', href: '/learn/devotional/', icon: 'book' },
      { label: 'Foundational Class', note: 'Start here — the basics of the faith', href: '/learn/foundational-class/', icon: 'seed' },
      { label: 'Discipleship Class', note: 'Grow as a follower of Jesus', href: '/learn/discipleship-class/', icon: 'steps' },
      { label: 'School of Ministry', note: 'Training for service', href: '/learn/school-of-ministry/', icon: 'cap' },
      { label: 'Student portal', note: 'Sign in to your classes', href: '/learn/portal/', icon: 'user' },
    ],
  },
  {
    title: 'Ministries',
    compact: true,
    items: [
      { label: 'Children’s Church', href: '/ministries/children/' },
      { label: 'Prayer Meeting', href: '/ministries/#prayer' },
      { label: 'Bible Study', href: '/ministries/#bible-study' },
    ],
  },
  {
    title: 'About us',
    compact: true,
    items: [
      { label: 'About us', href: '/about/' },
      { label: 'Mission & vision', href: '/about/mission-vision/' },
      { label: 'Leadership', href: '/about/leadership/' },
      { label: 'Our history', href: '/about/history/' },
      { label: 'Statement of faith', href: '/about/statement-of-faith/' },
      { label: 'Our pledge', href: '/about/pledge/' },
      { label: 'Announcements', href: '/announcements/' },
      { label: 'Contact us', href: '/contact/' },
    ],
  },
];

// In the visitor's browser, take the latest saved settings the page was drawn with (see Base.astro),
// so countdowns and other scripts match what the page shows.
if (typeof document !== 'undefined') {
  try {
    const el = document.getElementById('ds-settings');
    if (el?.textContent) {
      const d = JSON.parse(el.textContent);
      if (d.site?.contact) Object.assign(site.contact, d.site.contact);
      if (d.site?.socials) Object.assign(site.socials, d.site.socials);
      if (d.site?.name) site.name = d.site.name;
      if (Array.isArray(d.services) && d.services.length) (services as unknown as unknown[]).splice(0, services.length, ...d.services);
      if (Array.isArray(d.branches) && d.branches.length) (branches as unknown[]).splice(0, branches.length, ...d.branches);
      if (d.announcement) Object.assign(announcement, d.announcement);
      if (d.giving) Object.assign(giving, d.giving);
      if (d.dailyPrayer) Object.assign(dailyPrayer, d.dailyPrayer);
    }
  } catch { /* keep the defaults */ }
}

/** Live chat: minutes after the stream ends before the chat clears (Admin → Site settings → Live chat). The database reads it too (chat_cutoff()). */
export const liveChat = { clear_after: 30, team_clear_after: 30 };
export const audioStats = { show_public: false };
/** App opening greetings on special days (Admin → Site settings → App celebrations). true = on. */
export const celebrations: Record<string, boolean> = {
  new_year: true, palm_sunday: true, good_friday: true, easter: true, easter_monday: true, mothering_sunday: true, pentecost: true,
  children_day: true, democracy_day: true, fathers_day: true, independence_day: true, christmas_eve: true, christmas: true,
  boxing_day: true, watch_night: true, cs_founding: true, church_anniversary: true, pastor_day: true,
};
