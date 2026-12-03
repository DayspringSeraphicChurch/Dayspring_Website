// Turning Google Form / Sheet rows into website records. Server only.

/** Header → value, with headers matched loosely ("Phone Number", "Phone/WhatsApp", "Phone No."). */
export type SheetRow = Record<string, unknown>;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function pick(row: SheetRow, ...needles: string[]) {
  for (const n of needles) {
    const want = norm(n);
    for (const [k, v] of Object.entries(row)) {
      if (norm(k).includes(want)) {
        const s = clean(v);
        if (s) return s;
      }
    }
  }
  return '';
}
export const clean = (v: unknown, max = 2000) => String(v ?? '').replace(/\s+\n/g, '\n').trim().slice(0, max);

/** Nigerian numbers: "8066769895" → "08066769895". Keeps a second number after " / ". */
export function phone(raw: string) {
  return raw
    .split(/\s*[\/,;]\s*|\s+or\s+/i)
    .map((p) => {
      const d = p.replace(/\D/g, '');
      if (!d) return '';
      if (d.length === 10 && /^[789]/.test(d)) return '0' + d;
      if (d.startsWith('234') && d.length === 13) return '0' + d.slice(3);
      return d;
    })
    .filter(Boolean)
    .join(' / ');
}
/** Stable key for a person: their first phone number (last 10 digits), else their name. */
export function personKey(prefix: string, ph: string, name: string, extra = '') {
  const d = ph.split(' / ')[0].replace(/\D/g, '').slice(-10);
  return d.length >= 9 ? `${prefix}:${d}` : `${prefix}:${norm(name).replace(/ /g, '-')}${extra ? ':' + extra : ''}`;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Dates written many ways: 2026-07-26, 26/7/26, 09.08.2026, 26-07-2026, "July 26, 2026".
 *  Slash dates typed by hand are read day-first (Nigeria). ISO strings from Apps Script pass straight through. */
export function date(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) {
    let [, a, b, y] = m;
    let d = Number(a), mo = Number(b);
    // Google Form timestamps ("9/6/2026 14:57:26") put the month first; dates typed by hand put the day first.
    if (/\d{1,2}:\d{2}/.test(s) && Number(a) <= 12) [d, mo] = [Number(b), Number(a)];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    const yr = y.length === 2 ? 2000 + Number(y) : Number(y);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  m = s.toLowerCase().match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/) ?? null;
  if (m && MONTHS.includes(m[1])) return `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
  m = s.toLowerCase().match(/(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3})[a-z]*,?\s+(\d{4})/) ?? null;
  if (m && MONTHS.includes(m[2])) return `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
  return null;
}

const branchFrom = (area: string) => (/oke[\s-]*aro/i.test(area) ? 'oke-aro' : 'laibuga');

/** A row from the first-timer Form / Sheet → followup_people. `tab` is the sheet tab it came from. */
export function firstTimer(row: SheetRow, tab: string) {
  const name = pick(row, 'name').slice(0, 120);
  if (!name || /^#ref/i.test(name)) return null;
  const evangelism = /evangel|outreach/i.test(tab);
  const ph = phone(pick(row, 'phone'));
  const area = pick(row, 'address', 'area').slice(0, 120);
  const when = date(pick(row, 'date')) ?? date(pick(row, 'timestamp')) ?? (evangelism ? evangelismDate(tab) : null);
  // Older form versions put "When did you give your life to Christ?" in an unnamed column.
  let saved = pick(row, 'give your life');
  if (!saved) for (const [k, v] of Object.entries(row)) if (/^column/i.test(k) && /ago|today|year|month|week|recent/i.test(String(v))) { saved = clean(v); break; }
  const membership = pick(row, 'become a member');
  const status = pick(row, 'follow up status', 'status');
  const salvation = pick(row, 'salvation');
  const remarks = [pick(row, 'remarks'), pick(row, 'invite to church') && `Invite: ${pick(row, 'invite to church')}`, pick(row, 'follow up notes')].filter(Boolean).join(' · ');
  return {
    external_id: personKey('ft', ph, name, evangelism ? 'outreach' : ''),
    source: evangelism ? 'evangelism' : /form responses/i.test(tab) ? 'form' : 'sheet',
    name,
    phone: ph.slice(0, 60),
    area,
    branch: branchFrom(area),
    first_visit: when ?? new Date().toISOString().slice(0, 10),
    residency: pick(row, 'are you').slice(0, 40),
    occupation: pick(row, 'occupation').slice(0, 160),
    saved_when: saved.slice(0, 120),
    faith_stage: (pick(row, 'faith') || salvation).slice(0, 160),
    heard_via: pick(row, 'hear about').slice(0, 120),
    invited_by: pick(row, 'invited').slice(0, 120),
    membership: membership.slice(0, 40),
    wants: /^yes/i.test(membership) ? ['membership'] : [],
    stood_out: pick(row, 'stood out').slice(0, 1000),
    prayer: pick(row, 'prayer').slice(0, 1000),
    note: remarks.slice(0, 2000),
    kind: evangelism ? (/just got saved/i.test(salvation + ' ' + remarks) ? 'new_convert' : 'outreach') : /^(today|just now|this (week|service))/i.test(saved) ? 'new_convert' : 'first_timer',
    status: mapStatus(status),
    assigned_to: pick(row, 'assigned to').slice(0, 120),
    service: 'sunday',
  };
}
const evangelismDate = (tab: string) => {
  const m = tab.toLowerCase().match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*(\d{4})?/);
  if (!m) return null;
  const y = m[2] ?? String(new Date().getFullYear());
  return `${y}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-01`;
};
function mapStatus(s: string) {
  const t = s.toLowerCase();
  if (/joined|member/.test(t)) return 'member';
  if (/connected|came back|returned/.test(t)) return 'returned';
  if (/no response|unreachable/.test(t)) return 'unreachable';
  if (/contacted|follow/.test(t)) return 'contacted';
  return 'new';
}

/** A row from the Foundational Class application Form → lms_applications. */
export function application(row: SheetRow) {
  const full_name = pick(row, 'full name', 'name').slice(0, 120);
  if (!full_name) return null;
  const ph = phone(pick(row, 'phone', 'whatsapp'));
  const email = pick(row, 'email').toLowerCase().slice(0, 200);
  const skip = /^(timestamp|full name|phone|email|residential|gender|admission|date received|reviewed by|status|declaration)/i;
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) { const s = clean(v, 1500); if (s && !skip.test(k.trim())) answers[k.trim()] = s; }
  const st = pick(row, 'status').toLowerCase();
  const applied = date(pick(row, 'timestamp')) ?? date(pick(row, 'date received'));
  return {
    external_id: email ? `fc:${email}` : personKey('fc', ph, full_name),
    course: 'foundational-class',
    full_name,
    phone: ph.slice(0, 60),
    email,
    area: pick(row, 'address', 'area').slice(0, 200),
    gender: pick(row, 'gender').slice(0, 20),
    answers,
    applied_at: applied ? `${applied}T12:00:00Z` : new Date().toISOString(),
    status: /approved/.test(st) ? 'approved' : /review/.test(st) ? 'review' : /wait/.test(st) ? 'waitlisted' : /reject|declin/.test(st) ? 'rejected' : 'pending',
    admission_no: pick(row, 'admission').slice(0, 40),
    reviewed_by: pick(row, 'reviewed by').slice(0, 120),
  };
}
