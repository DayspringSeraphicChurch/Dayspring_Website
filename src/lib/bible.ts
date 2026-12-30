// Bible references: "John 3:16", "1 Corinthians 15:35-48, 50, 52", "Psalm 91", "John 3:16-4:2".
// The text is the King James Version, one file per book in public/bible/kjv/<1-66>.json: [chapter][verse] = text.
const BOOKS = ('Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,'
  + 'Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,'
  + 'Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,'
  + '1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation').split(',');
const key = (s: string) => s.toLowerCase().replace(/^(first|i)\s+/, '1').replace(/^(second|ii)\s+/, '2').replace(/^(third|iii)\s+/, '3').replace(/[^a-z0-9]/g, '');
const KEYS = BOOKS.map(key);
const ALSO: Record<string, string> = { songofsongs: 'songofsolomon', phil: 'philippians', philem: 'philemon', jn: 'john', '1jn': '1john', '2jn': '2john', '3jn': '3john', mt: 'matthew', mk: 'mark', lk: 'luke', jud: 'jude', judg: 'judges' };
const ONE_CHAPTER = ['Obadiah', 'Philemon', '2 John', '3 John', 'Jude'];

export interface Passage { book: number; from: [number, number]; to: [number, number] }

/** The passages in a reference, or null if it can't be read. Verse 1 to 999 = the whole chapter. */
export function parseRef(ref: string): Passage[] | null {
  const m = ref.trim().replace(/[–—]/g, '-').match(/^((?:[1-3]|i{1,3}|first|second|third)?\s*[a-z][a-z. ]*?)\.?\s*(\d[\d\s:.,;-]*)$/i);
  if (!m) return null;
  const k = ALSO[key(m[1])] ?? key(m[1]);
  let i = KEYS.indexOf(k);
  if (i < 0 && k.length > 2) { const near = KEYS.flatMap((x, n) => (x.startsWith(k) ? [n] : [])); if (near.length === 1) i = near[0]; }
  if (i < 0) return null;
  const one = ONE_CHAPTER.includes(BOOKS[i]);
  const out: Passage[] = [];
  let chapter = one ? 1 : 0;
  let verses = one; // after "15:35", a bare "50" is a verse, not a chapter
  for (const part of m[2].replace(/(\d)\.(\d)/g, '$1:$2').split(/[,;]/)) {
    const p = part.replace(/\s/g, '').match(/^(?:(\d+):)?(\d+)(?:-(?:(\d+):)?(\d+))?$/);
    if (!p) return null;
    const [c1, n1, c2, n2] = p.slice(1).map((x) => (x ? Number(x) : 0));
    if (c1) { chapter = c1; verses = true; }
    if (verses) out.push({ book: i + 1, from: [chapter, n1], to: [c2 || chapter, n2 || n1] });
    else { out.push({ book: i + 1, from: [n1, 1], to: [c2 || n2 || n1, c2 ? n2 : 999] }); }
    if (c2) chapter = c2;
  }
  return out;
}

export interface Verse { c: number; v: number; text: string }
const files = new Map<number, Promise<string[][]>>();

/** The verses of a reference; throws if it can't be read or loaded. */
export async function verses(ref: string): Promise<Verse[]> {
  const ps = parseRef(ref);
  if (!ps) throw new Error('unreadable reference');
  const { book } = ps[0];
  if (!files.has(book)) {
    files.set(book, fetch(`/bible/kjv/${book}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }));
    files.get(book)!.catch(() => files.delete(book)); // offline: try again next time
  }
  const text = await files.get(book)!;
  const out: Verse[] = [];
  for (const { from, to } of ps)
    for (let c = from[0]; c <= to[0]; c++)
      (text[c - 1] ?? []).forEach((t, i) => { if ((c > from[0] || i + 1 >= from[1]) && (c < to[0] || i + 1 <= to[1])) out.push({ c, v: i + 1, text: t }); });
  if (!out.length) throw new Error('no such verse');
  return out;
}

export const bibleHref = (ref: string) => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=KJV`;
