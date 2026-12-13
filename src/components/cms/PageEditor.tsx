// Admin → Page content (CMS stage 2). React + shadcn/ui.
// Every editable page, section and field comes from src/data/content.ts. Fields open filled with
// what the website shows now; only changes from the built-in text are saved (page_content table),
// so later improvements to the built-in text still reach unchanged fields.
import '@/styles/ui.css';
import * as React from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ExternalLink, ImagePlus, Loader2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { supabase } from '@/scripts/chat';
import type { CmsPage, Field, ItemField, PageValue, Section } from '@/data/content';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from '@/components/ui/card';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { Toaster } from '@/components/ui/sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

type Item = Record<string, string>;
type Values = Record<string, string | Item[]>;
type Saved = { value: PageValue; updated_at: string; updated_by: string };

const isList = (f: Field): f is Extract<Field, { type: 'list' }> => f.type === 'list';
const keyOf = (s: Section, f: { key: string }) => `${s.id}.${f.key}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What the page shows now: saved value or built-in default, for every field. */
function current(page: CmsPage, saved?: PageValue): Values {
  const out: Values = {};
  for (const s of page.sections) for (const f of s.fields) {
    const k = keyOf(s, f);
    const v = saved?.text?.[k];
    if (isList(f)) out[k] = Array.isArray(v) && v.length ? (v as Item[]).map((x) => ({ ...x })) : f.default.map((x) => ({ ...x }));
    else out[k] = typeof v === 'string' && (v.trim() || f.type === 'image') ? v : f.type === 'image' ? '' : f.default ?? '';
  }
  return out;
}

/** Keep only what differs from the built-in text. */
function diff(page: CmsPage, values: Values): Record<string, unknown> {
  const text: Record<string, unknown> = {};
  for (const s of page.sections) for (const f of s.fields) {
    const k = keyOf(s, f);
    const v = values[k];
    if (isList(f)) {
      const items = (v as Item[]).filter((it) => Object.values(it).some((x) => x?.trim()));
      if (!same(items, f.default)) text[k] = items;
    } else if (f.type === 'image') {
      if (v) text[k] = v;
    } else if ((v as string).trim() !== (f.default ?? '').trim()) text[k] = (v as string).trim();
  }
  return text;
}

function checkLink(v: string) {
  if (!v) return '';
  if (/^(\/|https?:\/\/|tel:|mailto:|#)/.test(v)) return '';
  return 'Start with / for a page on this site (like /visit/), or https:// for another website.';
}

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not read that picture'))), 'image/webp', 0.82));
}

// ── Field pieces ─────────────────────────────────────────────

function ImageField({ id, value, onChange, pageId, help }: { id: string; value: string; onChange: (v: string) => void; pageId: string; help?: string }) {
  const [busy, setBusy] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  async function upload(file?: File) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error('Use a JPG, PNG or WebP photo.'); return; }
    setBusy(true);
    try {
      const blob = await shrink(file);
      const path = `pages/${pageId}/${id.replace(/[^a-z0-9]+/gi, '-')}-${Date.now()}.webp`;
      const sb = supabase()!;
      const { error } = await sb.storage.from('site-media').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
      if (error) throw error;
      onChange(sb.storage.from('site-media').getPublicUrl(path).data.publicUrl);
      toast.success('Photo uploaded — press Save to put it on the page.');
    } catch (e) {
      toast.error(`Upload failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-center text-[11px] leading-tight text-muted-foreground">
        {value ? <img src={value} alt="" className="size-full object-cover" /> : <span className="px-1">Built-in photo</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} {value ? 'Change photo' : 'Upload a photo'}
        </Button>
        {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}><X /> Use built-in</Button>}
      </div>
      {help && <p className="basis-full text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

// Forms made in Admin → Forms, for "A form on this page".
const FormsContext = React.createContext<{ slug: string; title: string; published: boolean }[] | null>(null);

function FormPicker({ id, value, onChange, help }: { id: string; value: string; onChange: (v: string) => void; help?: string }) {
  const forms = React.useContext(FormsContext);
  const known = forms?.find((x) => x.slug === value);
  return (
    <>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <NativeSelectOption value="">— No form —</NativeSelectOption>
        {(forms ?? []).map((x) => <NativeSelectOption key={x.slug} value={x.slug}>{x.title}{x.published ? '' : ' (draft — not shown until published)'}</NativeSelectOption>)}
        {value && !known && forms && <NativeSelectOption value={value}>{value} (not found)</NativeSelectOption>}
      </NativeSelect>
      <p className="text-xs text-muted-foreground">{forms && !forms.length ? <>No forms yet — make one in <a className="font-semibold text-primary underline" href="/Jay-of-clay-09/forms/#new">Admin → Forms</a>.</> : help}</p>
    </>
  );
}

function TextField({ id, f, value, onChange, pageId }: { id: string; f: ItemField | Field; value: string; onChange: (v: string) => void; pageId: string }) {
  if (f.type === 'image') return <ImageField id={id} value={value} onChange={onChange} pageId={pageId} help={f.help} />;
  if (f.type === 'form') return <FormPicker id={id} value={value} onChange={onChange} help={f.help} />;
  if (f.type === 'toggle') return (
    <>
      <label className="flex items-center gap-2 text-sm font-semibold"><Switch id={id} checked={value === 'yes'} onCheckedChange={(v) => onChange(v ? 'yes' : 'no')} /> {value === 'yes' ? 'On' : 'Off'}</label>
      {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
    </>
  );
  const err = f.type === 'link' ? checkLink(value.trim()) : '';
  return (
    <>
      {f.type === 'textarea'
        ? <Textarea id={id} value={value} rows={Math.min(8, Math.max(2, Math.ceil(value.length / 80)))} onChange={(e) => onChange(e.target.value)} />
        : <Input id={id} value={value} inputMode={f.type === 'link' ? 'url' : undefined} placeholder={f.type === 'link' ? '/page/ or https://…' : undefined} aria-invalid={!!err} onChange={(e) => onChange(e.target.value)} />}
      {err ? <p className="text-xs text-destructive">{err}</p> : f.help ? <p className="text-xs text-muted-foreground">{f.help}</p> : null}
    </>
  );
}

function ListField({ id, f, items, onChange, pageId }: { id: string; f: Extract<Field, { type: 'list' }>; items: Item[]; onChange: (v: Item[]) => void; pageId: string }) {
  const move = (i: number, d: number) => { const n = [...items]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  const wideItem = f.item.some((x) => x.type === 'textarea');
  return (
    <div className="grid gap-3">
      {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
      <ol className="grid gap-3">
        {items.map((it, i) => (
          <li key={i} className="rounded-xl border bg-muted/50 p-3">
            <div className="mb-2 flex items-center gap-2">
              <Badge variant="secondary" className="capitalize">{f.itemName} {i + 1}</Badge>
              <span className="truncate text-sm font-semibold">{it.title || it.label || ''}</span>
              <div className="ml-auto flex gap-1">
                <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                <Button type="button" size="icon" variant="ghost" className="size-8 text-destructive" aria-label={`Remove ${f.itemName}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            </div>
            <div className={cn('grid gap-3', wideItem ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3')}>
              {f.item.map((x) => {
                const fid = `${id}-${i}-${x.key}`;
                return (
                  <div key={x.key} className={cn('grid content-start gap-1.5', (x.type === 'textarea' || x.type === 'image') && 'sm:col-span-full')}>
                    <Label htmlFor={fid}>{x.label}</Label>
                    <TextField id={fid} f={x} pageId={pageId} value={it[x.key] ?? ''} onChange={(v) => onChange(items.map((y, j) => (j === i ? { ...y, [x.key]: v } : y)))} />
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      <div>
        <Button type="button" variant="outline" size="sm" disabled={!!f.max && items.length >= f.max}
          onClick={() => onChange([...items, Object.fromEntries(f.item.map((x) => [x.key, '']))])}>
          <Plus /> Add a {f.itemName}
        </Button>
        {!!f.max && items.length >= f.max && <span className="ml-2 text-xs text-muted-foreground">Up to {f.max}.</span>}
      </div>
    </div>
  );
}

// ── The editor ───────────────────────────────────────────────

export default function PageEditor({ pages }: { pages: CmsPage[] }) {
  const [pageId, setPageId] = React.useState(() => {
    const h = typeof location !== 'undefined' ? location.hash.slice(1) : '';
    return pages.some((p) => p.id === h) ? h : pages[0].id;
  });
  const page = pages.find((p) => p.id === pageId)!;
  const [saved, setSaved] = React.useState<Record<string, Saved>>({});
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  // The edits, tagged with the page they belong to (so a page switch never shows another page's values).
  const [edit, setEdit] = React.useState<{ page: string; values: Values; hidden: string[]; order: string[] }>(() => ({ page: page.id, values: current(page), hidden: [], order: page.sections.map((s) => s.id) }));
  const [saving, setSaving] = React.useState(false);
  const [forms, setForms] = React.useState<{ slug: string; title: string; published: boolean }[] | null>(null);

  const baseline = React.useMemo(() => {
    const v = saved[pageId]?.value;
    const ids = page.sections.map((s) => s.id);
    const o = (v?.order ?? []).filter((x) => ids.includes(x));
    return { values: current(page, v), hidden: v?.hidden ?? [], order: [...o, ...ids.filter((x) => !o.includes(x))] };
  }, [saved, pageId, page]);
  const cur = edit.page === pageId ? edit : { page: pageId, ...baseline };
  const { values, hidden, order } = cur;
  const setValues = (fn: (v: Values) => Values) => setEdit((e) => ({ ...e, values: fn(e.values) }));
  const setHidden = (fn: (v: string[]) => string[]) => setEdit((e) => ({ ...e, hidden: fn(e.hidden) }));
  const setOrder = (fn: (v: string[]) => string[]) => setEdit((e) => ({ ...e, order: fn(e.order) }));
  const undo = () => setEdit({ page: pageId, ...baseline });
  const dirty = !same(values, baseline.values) || !same(hidden, baseline.hidden) || !same(order, baseline.order);

  React.useEffect(() => {
    // Forms are optional: if the forms table isn't there or this person can't see drafts, the list is just shorter.
    supabase()!.from('forms').select('slug, title, published').order('title').then(({ data }) => setForms((data ?? []) as typeof forms & object));
  }, []);
  React.useEffect(() => {
    (async () => {
      const { data, error } = await supabase()!.from('page_content').select('page, value, updated_at, updated_by');
      if (error) setLoadError(error.message);
      else setSaved(Object.fromEntries((data ?? []).map((r) => [r.page, r as Saved])));
      setLoading(false);
    })();
  }, []);
  // Load the chosen page's values when switching pages or after loading.
  React.useEffect(() => {
    setEdit({ page: pageId, ...baseline });
    history.replaceState(null, '', `#${pageId}`);
  }, [baseline, pageId]);
  // Warn before leaving with unsaved changes.
  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  function choose(id: string) {
    if (dirty && !confirm('You have changes on this page that are not saved. Leave them?')) return;
    setPageId(id);
  }

  async function save() {
    for (const s of page.sections) for (const f of s.fields) {
      const v = values[keyOf(s, f)];
      if (f.type === 'link' && checkLink((v as string).trim())) { toast.error(`Check the link in “${s.title}”.`); return; }
      if (isList(f) && (v as Item[]).some((it) => f.item.some((x) => x.type === 'link' && checkLink((it[x.key] ?? '').trim())))) { toast.error(`Check the links in “${s.title}”.`); return; }
    }
    setSaving(true);
    const value: PageValue = { text: diff(page, values) };
    if (hidden.length) value.hidden = hidden;
    if (page.orderable && !same(order, page.sections.map((s) => s.id))) value.order = order;
    const { data, error } = await supabase()!.from('page_content').upsert({ page: pageId, value }).select('page, value, updated_at, updated_by').single();
    setSaving(false);
    if (error) { toast.error(`Not saved: ${error.message}`); return; }
    setSaved((s) => ({ ...s, [pageId]: data as Saved }));
    toast.success('Saved — on the website within about a minute.');
  }

  async function resetPage() {
    const { error } = await supabase()!.from('page_content').delete().eq('page', pageId);
    if (error) { toast.error(error.message); return; }
    setSaved((s) => { const n = { ...s }; delete n[pageId]; return n; });
    toast.success('Back to the built-in text. The website updates within a minute.');
  }

  const groups = [...new Set(pages.map((p) => p.group))];
  const sections = page.orderable ? order.map((id) => page.sections.find((s) => s.id === id)!) : page.sections;
  const stamp = saved[pageId];

  return (
    <FormsContext.Provider value={forms}>
    <div className="ui grid gap-5 font-sans text-foreground lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">

      {/* Page picker: list on computers, dropdown on phones */}
      <nav aria-label="Pages" className="hidden rounded-xl border bg-card p-2 lg:sticky lg:top-[calc(var(--header-h)+1rem)] lg:block">
        {groups.map((g) => (
          <div key={g} className="mb-2 last:mb-0">
            <p className="px-2 pt-1 pb-1 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{g}</p>
            {pages.filter((p) => p.group === g).map((p) => (
              <button key={p.id} type="button" onClick={() => choose(p.id)}
                className={cn('flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent', p.id === pageId && 'bg-primary/15 font-semibold')}>
                {p.title}
                {saved[p.id] && <span className="size-2 rounded-full bg-primary" title="Changed from the built-in text" />}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="grid gap-1.5 lg:hidden">
        <Label htmlFor="page-pick">Page</Label>
        <NativeSelect id="page-pick" value={pageId} onChange={(e) => choose(e.target.value)} className="w-full">
          {groups.map((g) => (
            <NativeSelectOptGroup key={g} label={g}>
              {pages.filter((p) => p.group === g).map((p) => <NativeSelectOption key={p.id} value={p.id}>{p.title}{saved[p.id] ? ' •' : ''}</NativeSelectOption>)}
            </NativeSelectOptGroup>
          ))}
        </NativeSelect>
      </div>

      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-serif text-2xl">{page.title}</h2>
          {page.id !== 'footer' && page.path !== '/404' && (
            <a className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" href={page.path} target="_blank" rel="noopener">View page <ExternalLink className="size-3.5" /></a>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            {loading ? 'Loading…' : stamp ? `Last saved ${new Date(stamp.updated_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}${stamp.updated_by ? ` by ${stamp.updated_by}` : ''}` : 'Using the built-in text'}
          </span>
        </div>
        {page.note && <p className="text-sm text-muted-foreground">{page.note}</p>}
        {loadError && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">Couldn’t load saved text: {loadError}</p>}

        {sections.map((s, i) => {
          const off = hidden.includes(s.id);
          return (
            <Card key={s.id} className={cn('gap-4 py-5', off && 'opacity-60')}>
              <CardHeader className="px-5">
                <CardTitle className="text-base">{s.title}</CardTitle>
                {off && <CardDescription>Switched off — not shown on the page.</CardDescription>}
                {(s.hideable || page.orderable) && (
                  <CardAction className="flex items-center gap-1">
                    {page.orderable && (
                      <>
                        <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Move ${s.title} up`} disabled={i === 0}
                          onClick={() => setOrder((o) => { const n = [...o]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}><ArrowUp /></Button>
                        <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Move ${s.title} down`} disabled={i === sections.length - 1}
                          onClick={() => setOrder((o) => { const n = [...o]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; })}><ArrowDown /></Button>
                      </>
                    )}
                    {s.hideable && (
                      <label className="ml-1 flex items-center gap-2 text-xs font-semibold">
                        <Switch checked={!off} onCheckedChange={(on) => setHidden((h) => (on ? h.filter((x) => x !== s.id) : [...h, s.id]))} aria-label={`Show ${s.title}`} />
                        {off ? 'Off' : 'On'}
                      </label>
                    )}
                  </CardAction>
                )}
              </CardHeader>
              {s.fields.length > 0 && (
                <CardContent className="grid gap-4 px-5">
                  {s.fields.map((f) => {
                    const id = `${page.id}-${s.id}-${f.key}`;
                    const k = keyOf(s, f);
                    return (
                      <div key={k} className="grid gap-1.5">
                        <Label htmlFor={id}>{f.label}</Label>
                        {isList(f)
                          ? <ListField id={id} f={f} pageId={page.id} items={values[k] as Item[]} onChange={(v) => setValues((x) => ({ ...x, [k]: v }))} />
                          : <TextField id={id} f={f} pageId={page.id} value={values[k] as string} onChange={(v) => setValues((x) => ({ ...x, [k]: v }))} />}
                      </div>
                    );
                  })}
                </CardContent>
              )}
            </Card>
          );
        })}

        {/* Save bar */}
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur">
          <span className={cn('text-sm', dirty ? 'font-semibold' : 'text-muted-foreground')}>{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {saved[pageId] && (
              <AlertDialog>
                <AlertDialogTrigger asChild><Button type="button" variant="ghost" size="sm"><RotateCcw /> Built-in text</Button></AlertDialogTrigger>
                <AlertDialogContent className="ui">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Go back to the built-in text?</AlertDialogTitle>
                    <AlertDialogDescription>Everything saved for “{page.title}” is removed and the page shows its original words, photos and order again. This can’t be undone.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep my changes</AlertDialogCancel>
                    <AlertDialogAction onClick={resetPage} className="bg-destructive text-white hover:bg-destructive/90">Use built-in text</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <Button type="button" variant="outline" size="sm" disabled={!dirty || saving} onClick={undo}>Undo changes</Button>
            <Button type="button" size="sm" disabled={!dirty || saving || loading} onClick={save}>{saving && <Loader2 className="animate-spin" />} Save</Button>
          </div>
        </div>
      </div>
    </div>
    <Toaster position="top-center" richColors />
    </FormsContext.Provider>
  );
}
