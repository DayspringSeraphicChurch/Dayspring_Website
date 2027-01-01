// Special days greeted when the app opens (AppSplash). Moving feasts are worked out from Easter each year;
// the church anniversary, the Pastor's day and the C&S founding anniversary come from the church calendar.
// Each can be switched off in Admin → Site settings → App celebrations.
export type Celebration = { key: string; title: string; line: string; verse: string; ref: string; emoji: string; a: string; b: string };
type Def = Omit<Celebration, 'key'> & { when: (y: number) => string | null; calendar?: RegExp };

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const shift = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** Western Easter Sunday (Anonymous Gregorian algorithm). */
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}
const nthSunday = (y: number, month: number, n: number) => { const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay(); return iso(y, month, 1 + ((7 - first) % 7) + 7 * (n - 1)); };
const fixed = (m: number, d: number) => (y: number) => iso(y, m, d);
const fromEaster = (n: number) => (y: number) => shift(easter(y), n);

export const CELEBRATIONS: Record<string, Def> = {
  new_year: { title: 'Happy New Year!', line: 'Welcome to a new year of grace from all of us at Dayspring SC.', verse: 'Behold, I will do a new thing; now it shall spring forth.', ref: 'Isaiah 43:19', emoji: '🎆', a: '#ffb14a', b: '#2a1d4a', when: fixed(1, 1) },
  palm_sunday: { title: 'Hosanna! Happy Palm Sunday', line: 'The King is coming. Lift up your praise today.', verse: 'Blessed is he that cometh in the name of the Lord; Hosanna in the highest.', ref: 'Matthew 21:9', emoji: '🌿', a: '#7bd88f', b: '#1d3a26', when: fromEaster(-7) },
  good_friday: { title: 'Good Friday', line: 'We remember the love that took Jesus to the cross.', verse: 'For God so loved the world, that he gave his only begotten Son.', ref: 'John 3:16', emoji: '✝️', a: '#d9c7ff', b: '#1c1526', when: fromEaster(-2) },
  easter: { title: 'He is risen! Happy Easter', line: 'Christ is risen indeed. Rejoice with us today.', verse: 'He is not here: for he is risen, as he said.', ref: 'Matthew 28:6', emoji: '🌅', a: '#ffd36b', b: '#3a2552', when: fromEaster(0) },
  easter_monday: { title: 'Happy Easter Monday', line: 'Walk in resurrection power this week.', verse: 'Thanks be to God, which giveth us the victory through our Lord Jesus Christ.', ref: '1 Corinthians 15:57', emoji: '🕊️', a: '#ffd36b', b: '#2e2443', when: fromEaster(1) },
  mothering_sunday: { title: 'Happy Mothering Sunday', line: 'Celebrating every mother and mother figure among us.', verse: 'Her children arise up, and call her blessed.', ref: 'Proverbs 31:28', emoji: '💐', a: '#ff9ec4', b: '#3a1e33', when: fromEaster(-21) },
  pentecost: { title: 'Happy Pentecost Sunday', line: 'Be filled afresh with the Holy Spirit today.', verse: 'And they were all filled with the Holy Ghost.', ref: 'Acts 2:4', emoji: '🔥', a: '#ff6a1a', b: '#3a1a12', when: fromEaster(49) },
  children_day: { title: 'Happy Children’s Day', line: 'Celebrating the children of Dayspring, our heritage from the Lord.', verse: 'Suffer the little children to come unto me.', ref: 'Mark 10:14', emoji: '🎈', a: '#6ec6ff', b: '#1b2b44', when: fixed(5, 27) },
  democracy_day: { title: 'Happy Democracy Day', line: 'Praying for peace, justice and good leadership in Nigeria.', verse: 'Righteousness exalteth a nation.', ref: 'Proverbs 14:34', emoji: '🇳🇬', a: '#2bb673', b: '#0f2a1e', when: fixed(6, 12) },
  fathers_day: { title: 'Happy Father’s Day', line: 'Honouring the fathers and father figures among us.', verse: 'The just man walketh in his integrity: his children are blessed after him.', ref: 'Proverbs 20:7', emoji: '👔', a: '#8fb8ff', b: '#17243a', when: (y) => nthSunday(y, 6, 3) },
  independence_day: { title: 'Happy Independence Day, Nigeria!', line: 'Thanking God for our nation and praying for her future.', verse: 'Blessed is the nation whose God is the LORD.', ref: 'Psalm 33:12', emoji: '🇳🇬', a: '#2bb673', b: '#0f2a1e', when: fixed(10, 1) },
  christmas_eve: { title: 'Christmas Eve', line: 'The Saviour is near. Join us as we celebrate His birth.', verse: 'For unto us a child is born, unto us a son is given.', ref: 'Isaiah 9:6', emoji: '🕯️', a: '#ffcf6b', b: '#2b1414', when: fixed(12, 24) },
  christmas: { title: 'Merry Christmas!', line: 'From all of us at Dayspring SC: joy, peace and love to you and yours.', verse: 'For unto you is born this day … a Saviour, which is Christ the Lord.', ref: 'Luke 2:11', emoji: '🎄', a: '#ff5a5a', b: '#0f2b1c', when: fixed(12, 25) },
  boxing_day: { title: 'Happy Boxing Day', line: 'Keep the Christmas joy going. Share it with someone today.', verse: 'This is the day which the LORD hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24', emoji: '🎁', a: '#ff5a5a', b: '#1f2b14', when: fixed(12, 26) },
  watch_night: { title: 'Crossover Night', line: 'Thank God for this year and cross over with us into the new one.', verse: 'Thou crownest the year with thy goodness.', ref: 'Psalm 65:11', emoji: '✨', a: '#ffd36b', b: '#1a1530', when: fixed(12, 31) },
  cs_founding: { title: 'Happy C&S Founding Anniversary', line: 'Celebrating God’s faithfulness to the Cherubim & Seraphim family.', verse: 'Behold, how good and how pleasant it is for brethren to dwell together in unity!', ref: 'Psalm 133:1', emoji: '🙌🏾', a: '#ffb14a', b: '#241b3a', when: () => null, calendar: /(c\s*&\s*s|cherubim|orimolade).*(found|anniversar)|found(ing|ers)'?\s*day/i },
  church_anniversary: { title: 'Happy Anniversary, Dayspring!', line: 'Thank you for being part of this family. God has done great things.', verse: 'The LORD hath done great things for us; whereof we are glad.', ref: 'Psalm 126:3', emoji: '🎉', a: '#ffb14a', b: '#2a1d4a', when: () => null, calendar: /anniversar/i },
  pastor_day: { title: 'Celebrating our Pastor', line: 'Join us in honouring our Pastor today.', verse: 'Esteem them very highly in love for their work’s sake.', ref: '1 Thessalonians 5:13', emoji: '🙏🏾', a: '#ffd36b', b: '#2a1d4a', when: () => null, calendar: /pastor.*(birthday|appreciation)|(birthday|appreciation).*pastor/i },
};
/** The church's theme for a year: it replaces the New Year's Day words in that year only. Add a line each year. */
const YEAR_THEMES: Record<number, Partial<Omit<Celebration, 'key'>>> = {
  2027: { title: 'The Year of the Spirit', line: 'Happy New Year! Welcome to 2027 from all of us at Dayspring SC.' },
};
export const CELEBRATION_NAMES: Record<string, string> = {
  new_year: 'New Year’s Day (1 Jan)', palm_sunday: 'Palm Sunday', good_friday: 'Good Friday', easter: 'Easter Sunday', easter_monday: 'Easter Monday',
  mothering_sunday: 'Mothering Sunday', pentecost: 'Pentecost Sunday', children_day: 'Children’s Day (27 May)', democracy_day: 'Democracy Day (12 June)',
  fathers_day: 'Father’s Day (3rd Sunday of June)', independence_day: 'Independence Day (1 Oct)', christmas_eve: 'Christmas Eve', christmas: 'Christmas Day',
  boxing_day: 'Boxing Day', watch_night: 'Crossover / Watch Night (31 Dec)', cs_founding: 'C&S Founding Anniversary (from the church calendar)',
  church_anniversary: 'Church anniversary (from the church calendar)', pastor_day: 'Pastor’s birthday / appreciation (from the church calendar)',
};

/** Fixed and moving days for a date (YYYY-MM-DD). Calendar-based ones are checked separately. */
export function celebrationOn(day: string, on: Record<string, boolean>): Celebration | null {
  const y = Number(day.slice(0, 4));
  for (const [key, d] of Object.entries(CELEBRATIONS)) if (on[key] !== false && !d.calendar && d.when(y) === day) return { key, ...strip(d), ...(key === 'new_year' ? YEAR_THEMES[y] : {}) };
  return null;
}
/** Days that come from the church calendar: match today's events by title/description (most specific first). */
export function celebrationFromEvents(events: { title: string; description?: string }[], on: Record<string, boolean>): Celebration | null {
  for (const key of ['pastor_day', 'cs_founding', 'church_anniversary']) {
    const d = CELEBRATIONS[key];
    if (on[key] === false) continue;
    if (events.some((e) => d.calendar!.test(`${e.title} ${e.description ?? ''}`))) return { key, ...strip(d) };
  }
  return null;
}
function strip(d: Def): Omit<Celebration, 'key'> { const { when: _w, calendar: _c, ...rest } = d; return rest; }
