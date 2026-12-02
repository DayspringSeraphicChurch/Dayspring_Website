// Testimonies shown on the website: approved, public ones from the admin list (the old site's four were moved there).
// New ones come from the form: only people who chose "public", and only after the media team approves them.
export interface Testimony {
  id: string;
  category: string;
  body: string;
  shown_name: string;
  country?: string | null;
  created_at?: string;
  featured?: boolean;
}

export const categories = [
  'Miraculous Healing',
  'Miraculous Delivery',
  'New Baby',
  'Marital Victory',
  'Marriage / Wedding',
  'Total Deliverance',
  'New Job / Provision',
  'Victory over Enemies',
  'Divine Intervention',
  'Academic Success',
  'Salvation',
  'Other',
];


async function load(): Promise<Testimony[]> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const r = await fetch(`${url}/rest/v1/public_testimonies?select=*&order=created_at.desc&limit=300`, {
      headers: { apikey: key }, // works with both the new "publishable" key and the older "anon" key
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return [];
    return ((await r.json()) as Testimony[]).map((t) => ({ ...t, id: String(t.id) }));
  } catch {
    return [];
  }
}

const approved = await load();
export const testimonies: Testimony[] = [...approved].sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
