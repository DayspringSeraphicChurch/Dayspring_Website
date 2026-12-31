// Which of our messages were deleted by the host on Seraphmedia? Used by the server (chatBridge.ts) and the
// chat pages, so both decide the same way. Their list holds the last 50 messages of the broadcast on air now.
export type Shared = { sm_id?: string | null; created_at: string; device?: string | null };
export type Listed = { id: string | number; at: string };

export function deletedThere<T extends Shared>(rows: T[], list: Listed[], since: string | undefined, now = Date.now()): T[] {
  const began = Date.parse((since ?? '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')); // +0000 → +00:00, which Safari needs
  if (isNaN(began)) return []; // off air: their list says nothing about ours
  const there = new Set(list.map((t) => String(t.id)));
  // A full list has dropped its oldest messages, so only what came after its first one can be judged.
  const from = list.length >= 50 ? Math.max(began, ...[Math.min(...list.map((t) => Date.parse(t.at)))]) + 10_000 : began;
  const newest = Math.max(0, ...list.map((t) => Number(t.id)));
  return rows.filter((r) => {
    if (!r.sm_id || there.has(r.sm_id)) return false;
    const at = Date.parse(r.created_at);
    if (at < from) return false;
    // Their list already holds a later message, so it isn't simply behind.
    if (Number(r.sm_id) < newest) return true;
    // Otherwise give the list time to catch up. Ours can reach them up to 2 minutes after being written.
    return now - at > (r.device ? 180_000 : 30_000);
  });
}
