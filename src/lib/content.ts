// Reads a page's editable text (Admin → Page content), falling back to the built-in defaults
// in src/data/content.ts. Server only; the saved rows are loaded by the middleware (max once a minute).
import { cmsPage, type Field, type PageValue } from '../data/content';
import { savedPage } from './settings';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function pageContent(id: string) {
  const page = cmsPage(id);
  if (!page) throw new Error(`No editable page called "${id}" in src/data/content.ts`);
  const saved = (savedPage(id) ?? {}) as PageValue;
  const text = saved.text ?? {};
  const field = (key: string): Field | undefined => {
    const [s, f] = key.split('.');
    return page.sections.find((x) => x.id === s)?.fields.find((x) => x.key === f);
  };
  const ids = page.sections.map((s) => s.id);

  return {
    /** Text for "section.field": what was saved, or the built-in default. */
    t(key: string): string {
      const v = text[key];
      if (typeof v === 'string' && v.trim()) return v;
      const f = field(key);
      return f && f.type !== 'list' ? f.default ?? '' : '';
    },
    /** Same, safe to use with set:html — line breaks kept. */
    html(key: string): string {
      return esc(this.t(key)).replace(/\r?\n/g, '<br />');
    },
    /** An uploaded photo's address, or '' to keep the built-in photo. */
    img(key: string): string {
      const v = text[key];
      return typeof v === 'string' ? v.trim() : '';
    },
    /** A list (tiles, links, streams…): what was saved, or the built-in list. */
    list<T extends Record<string, string> = Record<string, string>>(key: string): T[] {
      const v = text[key];
      if (Array.isArray(v) && v.length) return v as T[];
      const f = field(key);
      return (f && f.type === 'list' ? f.default : []) as T[];
    },
    /** False when the section was switched off in admin. */
    shown(section: string): boolean {
      return !(saved.hidden ?? []).includes(section);
    },
    /** Section ids in the saved order (new sections keep their built-in place at the end). */
    order(): string[] {
      const o = (saved.order ?? []).filter((x) => ids.includes(x));
      return [...o, ...ids.filter((x) => !o.includes(x))];
    },
  };
}
