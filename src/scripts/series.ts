// Message names and the series they belong to. Used by /sermons/audio/ and /sermon-discussions/.
export const cleanName = (s: string) => s.replace(/_+/g, ' ').replace(/\s{2,}/g, ' ').trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()) : s);

const MONTH = '\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
/** "Christ Formation In Us_Pt_04" → "Christ Formation In Us". It is a series only when two or more messages share it. */
export function seriesOf(name: string) {
  const s = name
    .replace(/\s+—\s+.*$/, '') // "NMNM (New Morning New Mercy) — Wed, 2 Dec 2026" → "Travailing Prayer"
    .replace(new RegExp(`[\\s,|:–-]*${MONTH}\\s*\\d{1,2}(st|nd|rd|th)?\\b.*$`, 'i'), '')
    .replace(/[\s,|:–-]*\(?\b(part|pt|session|plenary session|day|vol|volume|episode|ep)\.?\s*[-#]?\s*\d+\)?.*$/i, '')
    .replace(/[\s,|:–-]+\d{1,3}$/, '')
    .replace(/[\s,|:–-]+$/, '')
    .trim();
  return titleCase(s || name);
}
