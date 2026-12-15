// CMS stage 3 — form builder: field types and the one set of checks used by the admin builder,
// the public form (in the browser) and the server (/api/forms/[slug]). Safe in the browser.

export const FIELD_TYPES = [
  { id: 'text', label: 'Short answer' },
  { id: 'textarea', label: 'Long answer' },
  { id: 'name', label: 'Name' },
  { id: 'nominee', label: 'Nominee (one name only)' },
  { id: 'phone', label: 'Phone / WhatsApp' },
  { id: 'email', label: 'Email' },
  { id: 'number', label: 'Number' },
  { id: 'date', label: 'Date' },
  { id: 'select', label: 'Dropdown (pick one)' },
  { id: 'radio', label: 'Choice buttons (pick one)' },
  { id: 'checkboxes', label: 'Tick boxes (pick any)' },
  { id: 'yesno', label: 'Yes / No' },
  { id: 'heading', label: 'Section heading (no answer)' },
] as const;
export type FieldType = (typeof FIELD_TYPES)[number]['id'];

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  help?: string;
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

export interface FormSettings {
  /** Button text. */
  submit?: string;
  /** Shown after sending. */
  success?: string;
  /** Telegram alert to team members who chose "Form responses". */
  alert?: boolean;
  /** Copy to the Google Sheet (one tab per form) through the forms Apps Script. */
  sheet?: boolean;
  /** E-mail copy to the church address (and `notify` addresses) through the same script. */
  email?: boolean;
  /** Extra e-mail addresses for the copy, separated by commas. */
  notify?: string;
  /** Stop taking answers after this date (YYYY-MM-DD, Lagos time). */
  closes_at?: string;
  /** Stop taking answers after this many. */
  max_responses?: number;
  /** One answer per phone number (needs a Phone question). Checked on the server. */
  one_per_phone?: boolean;
  /** What “one answer per person” checks: the phone number (default) or the email address. */
  one_by?: 'phone' | 'email';
}

export interface CmsForm {
  id: string;
  slug: string;
  title: string;
  intro: string;
  fields: FormField[];
  settings: FormSettings;
  published: boolean;
  updated_at?: string;
  updated_by?: string;
  /** Who made it (team member's user id). Old forms have none: only full access / oversight sees them. */
  created_by?: string | null;
  /** Team members it is shared with: they see and manage it and its answers too. */
  managers?: string[];
}

export const hasOptions = (t: FieldType) => t === 'select' || t === 'radio' || t === 'checkboxes';
export const takesAnswer = (t: FieldType) => t !== 'heading';

export const newFieldId = () => Math.random().toString(36).slice(2, 9);

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 58);

const MAX: Partial<Record<FieldType, number>> = { text: 300, name: 120, nominee: 80, phone: 40, email: 160, textarea: 5000, number: 30, date: 10 };

/** Clean and check answers against the form. Returns the cleaned answers and any problems (field id → message). */
export function checkAnswers(form: Pick<CmsForm, 'fields'>, raw: Record<string, unknown>) {
  const data: Record<string, string | string[]> = {};
  const errors: Record<string, string> = {};
  for (const f of form.fields) {
    if (!takesAnswer(f.type)) continue;
    const v = raw[f.id];
    if (f.type === 'checkboxes') {
      const list = (Array.isArray(v) ? v : v ? [v] : []).map(String).filter((x) => (f.options ?? []).includes(x));
      if (f.required && !list.length) errors[f.id] = 'Please tick at least one.';
      if (list.length) data[f.id] = list;
      continue;
    }
    const s = String(Array.isArray(v) ? v[0] ?? '' : v ?? '').trim().slice(0, MAX[f.type] ?? 1000);
    if (!s) {
      if (f.required) errors[f.id] = 'This is required.';
      continue;
    }
    if (f.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) errors[f.id] = 'That email doesn’t look right.';
    else if (f.type === 'nominee' && !isOneName(s)) errors[f.id] = 'Please write only one person’s name here.';
    else if (f.type === 'phone' && s.replace(/\D/g, '').length < 7) errors[f.id] = 'That number looks too short.';
    else if (f.type === 'number' && !/^-?\d+(\.\d+)?$/.test(s.replace(/,/g, ''))) errors[f.id] = 'Please enter a number.';
    else if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(s)) errors[f.id] = 'Please choose a date.';
    else if ((f.type === 'select' || f.type === 'radio') && !(f.options ?? []).includes(s)) errors[f.id] = 'Please choose one of the options.';
    else if (f.type === 'yesno' && s !== 'Yes' && s !== 'No') errors[f.id] = 'Please choose Yes or No.';
    data[f.id] = s;
  }
  return { data, errors };
}

/** The first answer of a given type (to pull out the person's name, phone and email). */
export function firstOf(form: Pick<CmsForm, 'fields'>, data: Record<string, string | string[]>, type: FieldType) {
  const f = form.fields.find((x) => x.type === type && typeof data[x.id] === 'string');
  return f ? String(data[f.id]) : '';
}

/** Problems with the form itself (before saving it in admin). */
export function checkForm(form: Pick<CmsForm, 'title' | 'slug' | 'fields'> & { settings?: FormSettings }) {
  const p: string[] = [];
  if (form.title.trim().length < 2) p.push('Give the form a title.');
  if (!/^[a-z0-9][a-z0-9-]{1,58}$/.test(form.slug)) p.push('The web address can only use small letters, numbers and dashes.');
  if (!form.fields.some((f) => takesAnswer(f.type))) p.push('Add at least one question.');
  form.fields.forEach((f, i) => {
    if (!f.label.trim()) p.push(`Question ${i + 1} needs a label.`);
    if (hasOptions(f.type) && (f.options ?? []).filter((o) => o.trim()).length < 2) p.push(`“${f.label || `Question ${i + 1}`}” needs at least two options.`);
  });
  const by = form.settings?.one_by === 'email' ? 'email' : 'phone';
  if (form.settings?.one_per_phone && !form.fields.some((f) => f.type === by && f.required)) p.push(by === 'email' ? '“One answer per person” by email needs a required Email question.' : '“One answer per person” needs a required Phone / WhatsApp question.');
  return p;
}

/** Is the form taking answers today? */
export function isOpen(form: Pick<CmsForm, 'published' | 'settings'>, count = 0, today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })) {
  if (!form.published) return false;
  if (form.settings.closes_at && today > form.settings.closes_at) return false;
  if (form.settings.max_responses && count >= form.settings.max_responses) return false;
  return true;
}

/**
 * A nominee box takes one person: no lists ("John, Mary", "Tolu & Seun", "Ade and Bisi", "A/B"),
 * no line breaks, and at most five words (names with titles like "Deacon Ade Bisi Olu" still fit).
 */
export function isOneName(s: string) {
  const t = s.trim();
  if (t.length < 2 || /[,;&/+\n|]/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length > 5) return false;
  return !words.some((w, i) => i > 0 && i < words.length - 1 && /^(and|or|n)$/i.test(w));
}

/** The same phone number written any way (0803…, +234 803…, 234-803…) → one key. */
export function phoneKey(s: string) {
  let d = s.replace(/\D/g, '');
  if (d.startsWith('234')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d.length >= 7 ? d : '';
}
