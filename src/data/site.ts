// Single source of truth for church facts used across the site.
// Edit here, not inside components.

export const site = {
  name: 'Dayspring Seraphic Church',
  shortName: 'Dayspring',
  tagline: 'Heralds of the New Dawn',
  description:
    'Dayspring Seraphic Church is a Christ-centred Cherubim & Seraphim church in Akure, Ondo State. Join us for worship, the Word, prayer and a welcoming church family.',
  url: 'https://www.dayspringseraphicchurch.org',
  timezone: 'Africa/Lagos',
  pastor: 'Pastor Sam Makanju',
  contact: {
    phone: '+2347059176093',
    phoneDisplay: '+234 705 917 6093',
    // TODO: confirm spelling — current site shows "dayspringingseraphs".
    email: 'dayspringingseraphs@gmail.com',
  },
  socials: {
    youtube: 'https://www.youtube.com/@DayspringSeraphicChurch',
    facebook: 'https://facebook.com/DayspringSC/',
    instagram: 'https://instagram.com/dayspringseraphicchurch/',
    telegram: 'https://t.me/PstSamMakanju',
  },
  youtubeChannelId: 'UCy9-3ajCGzP9bekDEJA5HeA',
};

/** day: 0 = Sunday … 6 = Saturday. Times are Africa/Lagos (WAT). */
export const services = [
  { id: 'sunday', name: 'Sunday Worship Service', short: 'Sunday Service', day: 0, dayName: 'Sunday', start: '07:45', durationMins: 180 },
  { id: 'tuesday', name: 'Prayer Meeting', short: 'Prayer Meeting', day: 2, dayName: 'Tuesday', start: '17:00', durationMins: 120 },
  { id: 'thursday', name: 'Bible Study', short: 'Bible Study', day: 4, dayName: 'Thursday', start: '17:00', durationMins: 120 },
] as const;

export const branches = [
  {
    name: 'Ilesha Garage',
    address: 'Laibuga House, Ilesha Garage, Akure South, Ondo State',
    mapsQuery: 'Laibuga House, Ilesha Garage, Akure, Ondo State, Nigeria',
  },
  {
    name: 'Omoluorogbo',
    // TODO: confirm wording — sent as "13/13 BUILDING, OPR OMOLUOROGBO GRAM, SCHOOL".
    address: '13/13 Building, opposite Omoluorogbo Grammar School, Akure, Ondo State',
    mapsQuery: 'Omoluorogbo Grammar School, Akure, Ondo State, Nigeria',
  },
];

export const nav = [
  { label: 'About', href: '/About_Us/aboutus.html' },
  { label: 'Sermons', href: '/Sermons/Messages.html' },
  { label: 'Visit', href: '/visit/' },
  { label: 'Announcements', href: '/Announcements/announcement.html' },
  { label: 'Camp Nehemiah', href: '/Camp-Nehemiah26/' },
  { label: 'Contact', href: '/Contact_Us/contact.html' },
];

export const giveHref = '/partner_with_us/';

/** Thin strip under the top bar. Set to null to hide it. */
export const announcement: { label: string; text: string; href: string; cta: string } | null = {
  label: 'New here?',
  text: 'Join us this Sunday at 7:45 AM — we would love to welcome you.',
  href: '/visit/',
  cta: 'Plan your visit',
};

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function mapsUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
