// When a live stream drops and comes back, Seraphmedia makes two (or more) replays of one service.
// This works out which replays belong together and names them "… (Part 1)", "… (Part 2)".
// A name someone typed is never changed.

/** A break up to this long is the same service coming back (20 minutes + one 2-minute check, as for live alerts). */
const SAME_SERVICE_MS = 22 * 60e3;
/** Replay times are approximate, so allow a small overlap. More than that is two streams at once, not a restart. */
const OVERLAP_MS = 2 * 60e3;

export type ReplayRow = { id: number; title: string; posted_at: string; duration?: number | null; auto_title?: string | null };

const PART = / \(Part (\d+)\)$/;
const partName = (base: string, n: number) => `${base.slice(0, 145)} (Part ${n})`;
/** The name the site chose for this replay, without the part number. */
const baseOf = (r: ReplayRow) => r.auto_title || r.title.replace(PART, '');
const endOf = (r: ReplayRow) => new Date(r.posted_at).getTime(); // posted_at is when the stream ENDED
const startOf = (r: ReplayRow) => endOf(r) - (r.duration ?? 0) * 1000;

/** True if `b` started within the allowed break after `a` ended. */
function follows(a: ReplayRow, b: ReplayRow) {
  if (!a.duration || !b.duration) return false; // start time unknown
  const gap = startOf(b) - endOf(a);
  return gap >= -OVERLAP_MS && gap <= SAME_SERVICE_MS;
}

/** The replay that `r` carries on from, if any (whatever it is called). */
export const previousReplay = (rows: ReplayRow[], r: ReplayRow) =>
  rows.filter((x) => x.id !== r.id && follows(x, r)).sort((a, b) => endOf(b) - endOf(a))[0];

/** The name the site would give each replay in `rows`. */
function siteNames(rows: ReplayRow[]) {
  const sorted = [...rows].sort((a, b) => startOf(a) - startOf(b));
  const part = new Map<number, number>();
  const names = new Map<number, string>();
  for (const r of sorted) {
    const before = sorted.filter((x) => x.id !== r.id && part.has(x.id) && baseOf(x) === baseOf(r) && follows(x, r));
    // First of its group: keep the number it already carries (an earlier part may have been deleted).
    part.set(r.id, before.length ? Math.max(...before.map((x) => part.get(x.id)!)) + 1 : Number(r.title.match(PART)?.[1] ?? 1));
  }
  for (const r of sorted) {
    const n = part.get(r.id)!;
    const split = n > 1 || PART.test(r.title) || sorted.some((x) => x.id !== r.id && baseOf(x) === baseOf(r) && follows(r, x));
    names.set(r.id, split ? partName(baseOf(r), n) : baseOf(r));
  }
  return names;
}

/** Which replays to rename now that `added` has arrived. `others` are the replays around it. */
export function partRenames(others: ReplayRow[], added: ReplayRow) {
  const was = siteNames(others);
  const now = siteNames([...others, added]);
  return [...others, added]
    // Not the name the site gave it → someone renamed it: leave it alone.
    .filter((r) => r.id === added.id || r.title === was.get(r.id))
    .map((r) => ({ id: r.id, from: r.title, to: now.get(r.id)! }))
    .filter((r) => r.from !== r.to);
}
