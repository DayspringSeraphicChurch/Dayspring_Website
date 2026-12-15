// Follow-up journeys: the planned steps after someone visits, and the wording of each message.
// Wording can be changed in Admin → Follow-up → Settings (saved in followup_config.templates);
// these are the defaults. Placeholders in {curly brackets} are filled in for each person.
import { site, services, branches, dailyPrayer } from '../data/site';

export type Journey = 'first_timer' | 'visitor' | 'new_convert' | 'outreach' | 'outreach_convert';
export type Step = { step: string; day: number; kind: 'call' | 'message'; title: string; template?: string };

export const journeyNames: Record<Journey, string> = {
  first_timer: 'First timer',
  visitor: 'Visiting (out of town)',
  new_convert: 'New convert',
  outreach: 'Met at outreach',
  outreach_convert: 'Saved at outreach',
};

// Day 0 = the day they came (or were met). No Foundational Class invite: the team invites people
// once they have settled into the church, usually after 2–3 months.
export const journeys: Record<Journey, Step[]> = {
  first_timer: [
    { step: 'd0-welcome', day: 0, kind: 'message', title: 'Send the welcome message', template: 'welcome' },
    { step: 'd1-call', day: 1, kind: 'call', title: 'Welcome call' },
    { step: 'd3-midweek', day: 3, kind: 'message', title: 'Midweek check-in message', template: 'midweek' },
    { step: 'd6-saturday', day: 6, kind: 'message', title: 'Saturday reminder for tomorrow', template: 'saturday' },
    { step: 'd8-call', day: 8, kind: 'call', title: 'Call: did they come back on Sunday?' },
    { step: 'd28-call', day: 28, kind: 'call', title: 'One-month check-in call' },
    { step: 'd56-call', day: 56, kind: 'call', title: 'Two-month call: are they settling in?' },
  ],
  visitor: [
    { step: 'd0-welcome', day: 0, kind: 'message', title: 'Send the welcome message', template: 'welcome' },
    { step: 'd2-visitor', day: 2, kind: 'message', title: '“You’re always welcome” message', template: 'visitor' },
  ],
  new_convert: [
    { step: 'd0-welcome', day: 0, kind: 'message', title: 'Send the welcome message', template: 'welcome' },
    { step: 'd1-call', day: 1, kind: 'call', title: 'Call: pray with them and welcome them into God’s family' },
    { step: 'd3-convert', day: 3, kind: 'message', title: 'Encouragement message', template: 'convert' },
    { step: 'd6-saturday', day: 6, kind: 'message', title: 'Saturday reminder for tomorrow', template: 'saturday' },
    { step: 'd8-call', day: 8, kind: 'call', title: 'Call: did they come on Sunday? How are they doing?' },
    { step: 'd14-call', day: 14, kind: 'call', title: 'Two-week call: questions, prayer needs' },
    { step: 'd28-call', day: 28, kind: 'call', title: 'One-month check-in call' },
    { step: 'd56-call', day: 56, kind: 'call', title: 'Two-month call: are they settling in?' },
  ],
  outreach_convert: [
    { step: 'd1-call', day: 1, kind: 'call', title: 'Call: pray with them and welcome them into God’s family' },
    { step: 'd3-convert', day: 3, kind: 'message', title: 'Encouragement message', template: 'convert' },
    { step: 'd5-outreach', day: 5, kind: 'message', title: 'Invite to church', template: 'outreach' },
    { step: 'd6-saturday', day: 6, kind: 'message', title: 'Saturday reminder for tomorrow', template: 'saturday' },
    { step: 'd8-call', day: 8, kind: 'call', title: 'Call: did they come on Sunday? How are they doing?' },
    { step: 'd14-call', day: 14, kind: 'call', title: 'Two-week call: questions, prayer needs' },
    { step: 'd28-call', day: 28, kind: 'call', title: 'One-month check-in call' },
  ],
  outreach: [
    { step: 'd1-call', day: 1, kind: 'call', title: 'Call: lovely meeting you, any prayer needs?' },
    { step: 'd3-outreach', day: 3, kind: 'message', title: 'Invite to church', template: 'outreach' },
    { step: 'd6-saturday', day: 6, kind: 'message', title: 'Saturday reminder for tomorrow', template: 'saturday' },
    { step: 'd13-call', day: 13, kind: 'call', title: 'Call: did they come? How are they?' },
  ],
};

export const templateNames: Record<string, string> = {
  welcome: 'Welcome (the day they come — also shown on the thank-you screen)',
  midweek: 'Midweek check-in',
  saturday: 'Saturday reminder',
  visitor: 'Visitor: you’re always welcome',
  convert: 'New convert encouragement',
  outreach: 'Outreach: invite to church',
};

export const defaultTemplates: Record<string, string> = {
  welcome:
    'Hello {name} 👋, thank you for worshipping with us at {church} today! We’re so glad you came. {pastor} and the whole Dayspring family are praying for you this week.\n\n' +
    '📱 Join our Telegram family for updates: {telegram}\n' +
    '🌐 For service times, sermons, events or anything you need, visit our website: {website}\n' +
    '🙏 Every {prayer_days}, we hold our Daily Contact prayer from {prayer_time}, live on Telegram.\n\n' +
    'Please save this number so you get our updates. God bless you!',
  midweek:
    'Hi {name}, it’s {sender} from Dayspring 😊 Just checking in on you this week. {midweek} You’re very welcome to join us! Directions: {map}',
  saturday:
    'Good evening {name}! We’d love to see you again tomorrow 🙌 {sunday} at {branch}. See you there, God bless you!',
  visitor:
    'Hello {name}, it was a joy having you at Dayspring! Whenever you’re in Akure, you’re always welcome 🤗 Our messages and live services are online too: {website}',
  convert:
    '{name}, welcome to the family of God! 🎉 “If anyone is in Christ, the new creation has come: the old has gone, the new is here!” (2 Corinthians 5:17). We’re praying for you. If you have any questions or need prayer, just reply here.',
  outreach:
    'Hello {name}, it’s {sender} from Dayspring Seraphic Church. It was lovely meeting you! We’d love to have you in church: {sunday} at {branch}. Directions: {map}',
};

const time12 = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** "Bro Tunde" / "Sis Bisi", from the first name and gender; just the first name when gender is unknown. */
export function callName(name: string, gender: string) {
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  const first = cap(name.trim().split(/\s+/)[0] || 'there');
  const titled = /^(bro|sis|brother|sister|mr|mrs|miss|dr|pastor|deacon|deaconess|evang|prophet)\b/i.test(name.trim());
  if (titled) return name.trim().split(/\s+/).slice(0, 2).map(cap).join(' ');
  return /^m/i.test(gender) ? `Bro ${first}` : /^f/i.test(gender) ? `Sis ${first}` : first;
}

export type Person = { name: string; gender?: string; branch?: string };

/** Fills a template for one person. Uses the saved Site settings (call loadSettings() first on the server). */
export function fill(template: string, p: Person, opts: { sender?: string; site?: string } = {}) {
  const br = (p.branch === 'oke-aro' ? branches[1] : branches[0]) ?? branches[0];
  const sun = services.find((s) => s.day === 0);
  const mid = services.find((s) => s.day === 4) ?? services.find((s) => s.day !== 0);
  const vars: Record<string, string> = {
    name: callName(p.name, p.gender ?? ''),
    church: site.name,
    pastor: site.pastor,
    sender: opts.sender || 'the follow-up team',
    website: (opts.site || site.url).replace(/^https?:\/\//, ''),
    telegram: site.socials.telegram,
    prayer_days: dailyPrayer.when.replace(/\s*[–-]\s*/, ' to '),
    prayer_time: `${time12(dailyPrayer.start)}–${time12(dailyPrayer.end)}`,
    sunday: sun ? `${sun.name} is on Sunday at ${time12(sun.start)}${sun.note ? ` (${sun.note.replace(/^./, (c) => c.toLowerCase())})` : ''}` : 'Sunday service',
    midweek: mid ? `Our ${mid.name} is on ${mid.dayName} at ${time12(mid.start)} at ${br?.name ?? 'church'}.` : '',
    branch: br?.name ?? 'church',
    map: (br as { pin?: string })?.pin || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(br?.mapsQuery ?? site.name)}`,
  };
  return template.replace(/\{(\w+)\}/g, (all, k) => vars[k] ?? all);
}

/** WhatsApp link with the message already typed. Nigerian numbers starting 0 become +234. */
export function waText(phone: string, text: string) {
  const d = phone.split('/')[0].replace(/\D/g, '').replace(/^0/, '234');
  return d.length >= 10 ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : '';
}

/** Which journey suits someone, from their answers. */
export function journeyFor(p: { kind?: string; residency?: string; saved_when?: string; source?: string }): Journey {
  const outreach = p.kind === 'outreach' || p.source === 'evangelism';
  if (p.kind === 'new_convert' || /^today/i.test(p.saved_when ?? '')) return outreach ? 'outreach_convert' : 'new_convert';
  if (outreach) return 'outreach';
  if (/visit/i.test(p.residency ?? '')) return 'visitor';
  return 'first_timer';
}
