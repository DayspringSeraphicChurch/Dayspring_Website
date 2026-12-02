// Testimonies shown on the website. The four below were already public on the old site.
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

const fromOldSite: Testimony[] = [
  { id: 'old-1', category: 'Miraculous Healing', shown_name: 'Atanda Margaret Omolara', country: 'Nigeria', featured: true, body: 'I am grateful to God for the salvation of my soul, the gift of Dayspring Seraphic Church. I am also grateful for sound and perfect health, for divine healing. I also want to thank him for supernatural provision. May his name be praised for ever. Amen!' },
  { id: 'old-2', category: 'Marriage / Wedding', shown_name: 'Funmilayo Ayeni', country: 'Nigeria', body: "I bless the name of God for the fulfilment of his word over my life. He gave me his word on marital settlement during Camp Nehemiah 2025 even when there was no relationship commitment anywhere, and his word was made perfect and a reality in July 2026. The devil pulled his strings through fear, anxiety, doubt and confusion, but God's word remains YES and AMEN. Glory to God!" },
  { id: 'old-3', category: 'Miraculous Healing', shown_name: 'Suru Rachel', country: 'Nigeria', body: "I want to thank God over my life. Last week I was very ill but the Lord healed me. I'm hale and healthy!" },
  { id: 'old-4', category: 'Divine Intervention', shown_name: 'Josephine Olarinde', country: 'Nigeria', body: 'I want to thank God for being intentional about my life. I want to appreciate him for preservation and sustenance, and for the success he gave me in my exams. May he alone be glorified, in Jesus’ name.' },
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
const inDb = new Set(approved.map((t) => t.shown_name.trim().toLowerCase()));
const moved = fromOldSite.some((t) => inDb.has(t.shown_name.trim().toLowerCase()));
export const testimonies: Testimony[] = [...approved, ...(moved ? [] : fromOldSite)].sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
