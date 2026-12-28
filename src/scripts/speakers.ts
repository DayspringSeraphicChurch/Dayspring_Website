// Clean speaker names for uploaded messages. Used by /sermons/audio/ and Admin → Discussion guides.
export const spKey = (p: string) =>
  p.toLowerCase().replace(/\b(pst|pastor|prophet|proph|min|minister|mrs|mr|rev|reverend|apostle|apst|dr|evang|evangelist|bro|sis)\b\.?/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

// One clean speaker name per person. Session details are dropped ("PASTOR SAM MAKANJU-PLENARY
// SESSION 1" → Pastor Sam Makanju), known people get one spelling, and anything that isn't a
// person (a programme, the church account, empty) goes under "Others".
const ALIASES: Record<string, string> = {
  'sam makanju': 'Pastor Sam Makanju',
  'tife makanju': 'Pastor Mrs Tife Makanju',
  'aduragbemi': 'Sis Aduragbemi',
  'kaka aduragbemi': 'Sis Aduragbemi',
  'aduragbemi kaka': 'Sis Aduragbemi',
  'ajose': 'Pastor Ajose Odukoya',
  'ajose odukoya': 'Pastor Ajose Odukoya',
};
const NOT_A_PERSON = /^(day\s*\d|plenary|holy ghost|question|q\s*&\s*a|worship|praise|intercession|intersession|dayspring|seraphic|church|choir|service|programme|program|session|unknown|various|camp)/i;
const TITLE_WORDS: Record<string, string> = { pst: 'Pastor', pastor: 'Pastor', prophet: 'Prophet', proph: 'Prophet', min: 'Min.', minister: 'Minister', mrs: 'Mrs', mr: 'Mr', rev: 'Rev.', reverend: 'Rev.', apostle: 'Apostle', apst: 'Apostle', dr: 'Dr', evang: 'Evang.', evangelist: 'Evangelist', bro: 'Bro', sis: 'Sis', matron: 'Matron', deacon: 'Deacon', deaconess: 'Deaconess' };
export function speakerOf(performer: string | null) {
  let p = (performer ?? '').replace(/_/g, ' ').trim();
  p = p.replace(/\s*(?:-{1,2}|–|—|:|,)\s*(?:plenary|session|day|part|pt|vol|service)\b.*$/i, '').replace(/\s*\(.*\)\s*$/, '').trim();
  if (!p || NOT_A_PERSON.test(p)) return 'Others';
  const key = spKey(p);
  if (!key) return 'Others';
  if (ALIASES[key]) return ALIASES[key];
  // "Pst Mrs Makanju" is Pastor Mrs Tife Makanju (plain "Pastor Makanju" stays as it is).
  if (/\bmrs\b/i.test(p) && key === 'makanju') return 'Pastor Mrs Tife Makanju';
  return p.toLowerCase().split(/\s+/).map((w) => { const bare = w.replace(/\.$/, ''); return TITLE_WORDS[bare] ?? w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
}

// Many uploads carry the preacher only in the title ("Shilo Sunday 6 Dr. Feranmi Ajewole 9th Feb. 2025").
// Falls back to a title word (Pst, Dr, Bro…) followed by one or two names; 'Others' when there is none.
const NOT_A_NAME = /^(prophetic|declaration|charge|session|service|day|gap|and|on|in|the|of|mon|tue|tues|wed|thu|thurs|fri|sat|sun|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|ii|ll|l)$/i;
export function speakerFrom(performer: string | null, title: string) {
  const named = speakerOf(performer);
  if (named !== 'Others') return named;
  const m = title.replace(/_/g, ' ').replace(/\.mp3$/i, '')
    .match(/\b((?:(?:pst|pastor|prophet|proph|pro|min|minister|mrs|rev|apostle|dr|evang|evangelist|bro|sis|matron|deacon|deaconess)\b\.?\s*)+)([a-z]+)(?:\.?\s+([a-z]+))?/i);
  if (!m || NOT_A_NAME.test(m[2])) return 'Others';
  // Doubled letters are typing slips ("Ssam", "Maakanju").
  const name = [m[2], m[3]].filter((w) => w && !NOT_A_NAME.test(w)).map((w) => w.replace(/([a-z])\1+/gi, '$1')).join(' ');
  const short = { sam: 'Sam Makanju', tife: 'Tife Makanju' }[name.toLowerCase()];
  return speakerOf(`${m[1].trim().replace(/\bpro\b\.?/i, 'Prophet')} ${short ?? name}`);
}
