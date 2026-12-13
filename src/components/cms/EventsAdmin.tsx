// Admin → Events (CMS stage 4). Add, edit, hide or remove special events. React + shadcn/ui.
// Built-in events (src/data/events.ts) can be changed (the change is saved as a row in `church_events`
// with the same slug) or hidden; new events are rows of their own. The website picks it up within a minute.
import '@/styles/ui.css';
import * as React from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { supabase } from '@/scripts/chat';
import type { ChurchEvent, Speaker } from '@/data/events';
import { slugify } from '@/lib/forms';
import { uploadPhoto } from './upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Toaster } from '@/components/ui/sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

type Row = { slug: string; data: ChurchEvent; hidden: boolean; updated_at: string; updated_by: string };
type Item = { ev: ChurchEvent; builtIn: boolean; row?: Row };
type Props = { builtIn: ChurchEvent[]; images: Record<string, string> };

const sb = () => supabase()!;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const first = (e: ChurchEvent) => e.dates[0]?.start ?? '';
const last = (e: ChurchEvent) => { const d = e.dates[e.dates.length - 1]; return d ? d.end ?? d.start : ''; };
const nice = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const isUrl = (s?: string) => !!s && /^https?:\/\//.test(s);
const blank = (): ChurchEvent => ({ slug: '', title: '', dates: [{ start: '' }], tag: '', venue: 'Laibuga House, Ilesha Garage, Akure, Ondo State' });

// ── Small editors ───────────────────────────────────────────

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn('grid content-start gap-1.5', wide && 'sm:col-span-full')}>
      <Label>{label}{hint && <span className="font-normal text-muted-foreground"> {hint}</span>}</Label>
      {children}
    </div>
  );
}

function Photo({ value, images, onChange, folder, label }: { value?: string; images: Record<string, string>; onChange: (v: string | undefined) => void; folder: string; label: string }) {
  const [busy, setBusy] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  const src = isUrl(value) ? value : value ? images[value] : '';
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-center text-[11px] text-muted-foreground">
        {src ? <img src={src} alt="" className="size-full object-cover" /> : <span className="px-1">No {label.toLowerCase()}</span>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Upload ${label}`}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          try { onChange(await uploadPhoto(f, folder, label)); toast.success(`${label} uploaded — press Save to keep it.`); }
          catch (err) { toast.error((err as Error).message); }
          finally { setBusy(false); e.target.value = ''; }
        }} />
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} {value ? `Change ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}
      </Button>
      {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)}><X /> Remove</Button>}
    </div>
  );
}

/** A list of small records with add / remove / reorder. */
function List<T extends object>({ items, onChange, make, name, render }: {
  items: T[]; onChange: (v: T[]) => void; make: () => T; name: string; render: (it: T, set: (p: Partial<T>) => void, i: number) => React.ReactNode;
}) {
  const move = (i: number, d: number) => { const n = [...items]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <div className="grid gap-2">
      {items.map((it, i) => (
        <div key={i} className="relative rounded-xl border bg-muted/50 p-3 pt-10">
          <div className="absolute top-1.5 right-1.5 flex gap-1">
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
            <Button type="button" size="icon" variant="ghost" className="size-8 text-destructive" aria-label={`Remove ${name}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
          <span className="absolute top-3 left-3 text-xs font-semibold text-muted-foreground capitalize">{name} {i + 1}</span>
          <div className="grid gap-3 sm:grid-cols-2">{render(it, (p) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x))), i)}</div>
        </div>
      ))}
      <div><Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, make()])}><Plus /> Add {name}</Button></div>
    </div>
  );
}

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5"><CardTitle className="text-base">{title}</CardTitle>{desc && <CardDescription>{desc}</CardDescription>}</CardHeader>
      <CardContent className="grid gap-4 px-5 sm:grid-cols-2">{children}</CardContent>
    </Card>
  );
}

// ── Editor ──────────────────────────────────────────────────

/** Remove empty bits so saved events stay tidy. */
function tidy(e: ChurchEvent): ChurchEvent {
  const t = (s?: string) => s?.trim() || undefined;
  const out: ChurchEvent = {
    slug: e.slug.trim(), title: e.title.trim(), tag: e.tag.trim() || 'Event',
    dates: e.dates.filter((d) => d.start).map((d) => ({ start: d.start, ...(d.end && d.end !== d.start ? { end: d.end } : {}), ...(t(d.label) ? { label: t(d.label) } : {}) })),
  };
  const opt: Partial<ChurchEvent> = {
    summary: t(e.summary), theme: t(e.theme), scripture: t(e.scripture), flyer: t(e.flyer), venue: t(e.venue), href: t(e.href), sermonLabel: t(e.sermonLabel),
    speakers: e.speakers?.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), ...(t(s.role) ? { role: t(s.role) } : {}), ...(t(s.photo) ? { photo: t(s.photo) } : {}), ...(t(s.bio) ? { bio: t(s.bio) } : {}) })),
    times: e.times?.filter((x) => x.label.trim() || x.time.trim()),
    register: e.register?.href?.trim() ? { href: e.register.href.trim(), ...(t(e.register.note) ? { note: t(e.register.note) } : {}) } : undefined,
    give: e.give?.number?.trim() ? { ...e.give, online: t(e.give.online) } : undefined,
    notes: e.notes?.map((n) => n.trim()).filter(Boolean),
    about: e.about?.map((n) => n.trim()).filter(Boolean),
    pillars: e.pillars?.filter((p) => p.title.trim() || p.text.trim()),
    schedule: e.schedule?.filter((d) => d.day.trim() || d.sessions.length),
  };
  for (const [k, v] of Object.entries(opt)) if (v !== undefined && !(Array.isArray(v) && !v.length)) (out as unknown as Record<string, unknown>)[k] = v;
  return out;
}

function EventEditor({ item, all, images, tags, onBack, onSaved }: {
  item?: Item; all: Item[]; images: Record<string, string>; tags: string[]; onBack: () => void; onSaved: (r: Row | null, slug: string) => void;
}) {
  const start = item?.ev ?? blank();
  const [e, setE] = React.useState<ChurchEvent>(() => JSON.parse(JSON.stringify(start)));
  const [saving, setSaving] = React.useState(false);
  const isNew = !item;
  const set = (p: Partial<ChurchEvent>) => setE((x) => ({ ...x, ...p }));
  const dirty = JSON.stringify(tidy(e)) !== JSON.stringify(tidy(start));
  const folder = `events/${e.slug || 'new'}`;

  async function save() {
    const ev = tidy(e);
    if (!ev.title) return toast.error('Give the event a title.');
    if (!ev.dates.length) return toast.error('Add at least one date.');
    if (ev.dates.some((d) => d.end && d.end < d.start)) return toast.error('An end date is before its start date.');
    if (isNew) {
      if (!/^[a-z0-9][a-z0-9-]{1,70}$/.test(ev.slug)) return toast.error('The web address can only use small letters, numbers and dashes.');
      if (all.some((x) => x.ev.slug === ev.slug)) return toast.error('Another event already uses that web address — add the year, e.g. youth-camp-2027.');
    }
    if (ev.href && !/^(\/|https?:\/\/)/.test(ev.href)) return toast.error('“Link instead” must start with / or https://');
    if (ev.register && !/^https?:\/\//.test(ev.register.href)) return toast.error('The registration link must start with https://');
    setSaving(true);
    const { data, error } = await sb().from('church_events').upsert({ slug: ev.slug, data: ev, hidden: false }).select('*').single();
    setSaving(false);
    if (error) return toast.error(`Not saved: ${error.message}`);
    toast.success('Saved — on the website within about a minute.');
    onSaved(data as Row, ev.slug);
  }

  const timesHint = 'e.g. “Fri 3 Apr” · “5:00 PM”';
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => (!dirty || confirm('Leave without saving your changes?')) && onBack()}><ArrowLeft /> All events</Button>
        <h2 className="font-serif text-2xl">{isNew ? 'New event' : e.title}</h2>
        {item?.builtIn && <Badge variant="secondary">Built into the site{item.row ? ' · changed' : ''}</Badge>}
      </div>

      <Section title="The basics">
        <Field label="Title" wide><Input value={e.title} onChange={(x) => set({ title: x.target.value, ...(isNew ? { slug: slugify(`${x.target.value} ${first(e).slice(0, 4)}`) } : {}) })} placeholder="e.g. Youth Camp" /></Field>
        <Field label="Web address" wide>
          <div className="flex items-center gap-1 text-sm"><span className="shrink-0 text-muted-foreground">/events/</span>
            <Input value={e.slug} readOnly={!isNew} onChange={(x) => set({ slug: slugify(x.target.value) })} />
          </div>
          {!isNew && <p className="text-xs text-muted-foreground">Fixed once saved, so shared links keep working.</p>}
        </Field>
        <Field label="Kind of event" hint="(the small label)">
          <Input list="ev-tags" value={e.tag} onChange={(x) => set({ tag: x.target.value })} placeholder="Conference, Prayer, Youth…" />
          <datalist id="ev-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
        </Field>
        <Field label="Venue"><Input value={e.venue ?? ''} onChange={(x) => set({ venue: x.target.value })} /></Field>
        <Field label="Theme" hint="(optional)"><Input value={e.theme ?? ''} onChange={(x) => set({ theme: x.target.value })} /></Field>
        <Field label="Scripture" hint="(optional)"><Input value={e.scripture ?? ''} onChange={(x) => set({ scripture: x.target.value })} placeholder="e.g. Psalm 84:7" /></Field>
        <Field label="One-line summary" hint="(optional)" wide><Input value={e.summary ?? ''} onChange={(x) => set({ summary: x.target.value })} /></Field>
        <Field label="Link instead of an event page" hint="(optional — e.g. /ministries/children/)" wide><Input value={e.href ?? ''} onChange={(x) => set({ href: x.target.value })} /></Field>
      </Section>

      <Section title="Dates" desc="One line per date or date range. Two separate days (like the 12 Hours Prayer) are two lines.">
        <div className="sm:col-span-full">
          <List items={e.dates} name="date" make={(): ChurchEvent['dates'][number] => ({ start: '' })} onChange={(dates) => set({ dates })} render={(d, setD) => (
            <>
              <Field label="Starts"><Input type="date" value={d.start} onChange={(x) => setD({ start: x.target.value })} /></Field>
              <Field label="Ends" hint="(if more than one day)"><Input type="date" value={d.end ?? ''} min={d.start} onChange={(x) => setD({ end: x.target.value || undefined })} /></Field>
            </>
          )} />
        </div>
      </Section>

      <Section title="Flyer">
        <div className="sm:col-span-full"><Photo label="Flyer" value={e.flyer} images={images} folder={folder} onChange={(flyer) => set({ flyer })} /></div>
      </Section>

      <Section title="Session times" desc={timesHint}>
        <div className="sm:col-span-full">
          <List items={e.times ?? []} name="session" make={() => ({ label: '', time: '' })} onChange={(times) => set({ times })} render={(t, setT) => (
            <><Field label="Day"><Input value={t.label} onChange={(x) => setT({ label: x.target.value })} placeholder="Fri 3 Apr" /></Field>
              <Field label="Time"><Input value={t.time} onChange={(x) => setT({ time: x.target.value })} placeholder="5:00 PM" /></Field></>
          )} />
        </div>
      </Section>

      <Section title="Ministering" desc="Speakers with a photo get a portrait section on the event page.">
        <div className="sm:col-span-full">
          <List items={e.speakers ?? []} name="speaker" make={(): Speaker => ({ name: '' })} onChange={(speakers) => set({ speakers })} render={(s, setS) => (
            <><Field label="Name"><Input value={s.name} onChange={(x) => setS({ name: x.target.value })} /></Field>
              <Field label="Role"><Input value={s.role ?? ''} onChange={(x) => setS({ role: x.target.value })} placeholder="Guest Minister" /></Field>
              <Field label="Photo" wide><Photo label="Photo" value={s.photo} images={images} folder={`${folder}/speakers`} onChange={(photo) => setS({ photo })} /></Field>
              <Field label="Short bio" hint="(optional)" wide><Textarea rows={2} value={s.bio ?? ''} onChange={(x) => setS({ bio: x.target.value })} /></Field></>
          )} />
        </div>
      </Section>

      <Section title="Registration" desc="Optional. A button on the event page.">
        <Field label="Registration link" wide><Input value={e.register?.href ?? ''} onChange={(x) => set({ register: { ...e.register, href: x.target.value } })} placeholder="https://… (a builder form: https://www.dayspringsc.org/forms/…)" /></Field>
        <Field label="Note under the button" wide><Input value={e.register?.note ?? ''} onChange={(x) => set({ register: { href: e.register?.href ?? '', note: x.target.value } })} placeholder="Registration is free but compulsory." /></Field>
      </Section>

      <Section title="About the event" desc="Optional. Paragraphs, separated by an empty line.">
        <div className="sm:col-span-full">
          <Textarea rows={6} value={(e.about ?? []).join('\n\n')} onChange={(x) => set({ about: x.target.value.split(/\n\s*\n/) })} />
        </div>
      </Section>

      <Section title="What to expect" desc="Optional short points.">
        <div className="sm:col-span-full">
          <List items={e.pillars ?? []} name="point" make={() => ({ title: '', text: '' })} onChange={(pillars) => set({ pillars })} render={(p, setP) => (
            <><Field label="Title"><Input value={p.title} onChange={(x) => setP({ title: x.target.value })} /></Field>
              <Field label="Text"><Input value={p.text} onChange={(x) => setP({ text: x.target.value })} /></Field></>
          )} />
        </div>
      </Section>

      <Section title="Programme" desc="Optional, day by day. Sessions: one per line as “time | what | who”, e.g. “9:00 AM | Opening prayer | Pastor Sam”.">
        <div className="sm:col-span-full">
          <List items={e.schedule ?? []} name="day" make={() => ({ day: '', date: '', sessions: [] })} onChange={(schedule) => set({ schedule })} render={(d, setD) => (
            <><Field label="Day"><Input value={d.day} onChange={(x) => setD({ day: x.target.value })} placeholder="Day 1 · Friday" /></Field>
              <Field label="Date"><Input value={d.date} onChange={(x) => setD({ date: x.target.value })} placeholder="3 April" /></Field>
              <Field label="Sessions" wide>
                <Textarea rows={Math.max(3, d.sessions.length + 1)} defaultValue={d.sessions.map((s) => [s.time, s.title, s.who].filter(Boolean).join(' | ')).join('\n')}
                  onBlur={(x) => setD({ sessions: x.target.value.split('\n').map((l) => l.split('|').map((p) => p.trim())).filter((p) => p.some(Boolean)).map(([time = '', title = '', who]) => ({ time, title, ...(who ? { who } : {}) })) })} />
              </Field></>
          )} />
        </div>
      </Section>

      <Section title="Giving for this event" desc="Optional. A bank account shown on the event page.">
        <Field label="Bank"><Input value={e.give?.bank ?? ''} onChange={(x) => set({ give: { bank: x.target.value, number: e.give?.number ?? '', name: e.give?.name ?? '', label: e.give?.label ?? '', online: e.give?.online } })} /></Field>
        <Field label="Account number"><Input inputMode="numeric" value={e.give?.number ?? ''} onChange={(x) => set({ give: { bank: e.give?.bank ?? '', number: x.target.value.replace(/\D/g, ''), name: e.give?.name ?? '', label: e.give?.label ?? '', online: e.give?.online } })} /></Field>
        <Field label="Account name"><Input value={e.give?.name ?? ''} onChange={(x) => set({ give: { bank: e.give?.bank ?? '', number: e.give?.number ?? '', name: x.target.value, label: e.give?.label ?? '', online: e.give?.online } })} /></Field>
        <Field label="What it’s for"><Input value={e.give?.label ?? ''} onChange={(x) => set({ give: { bank: e.give?.bank ?? '', number: e.give?.number ?? '', name: e.give?.name ?? '', label: x.target.value, online: e.give?.online } })} placeholder="Camp giving & partnership" /></Field>
      </Section>

      <Section title="Notes and messages" desc="Optional.">
        <Field label="Notes" hint="(one per line)" wide><Textarea rows={3} value={(e.notes ?? []).join('\n')} onChange={(x) => set({ notes: x.target.value.split('\n') })} /></Field>
        <Field label="Sermon label on YouTube" hint="(shows “Watch the messages”)" wide><Input value={e.sermonLabel ?? ''} onChange={(x) => set({ sermonLabel: x.target.value })} placeholder="e.g. Camp Nehemiah 2026" /></Field>
      </Section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur">
        <span className={cn('text-sm', dirty ? 'font-semibold' : 'text-muted-foreground')}>{dirty ? 'Unsaved changes' : 'No changes'}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {item?.builtIn && item.row && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="ghost" size="sm"><RotateCcw /> Built-in version</Button></AlertDialogTrigger>
              <AlertDialogContent className="ui">
                <AlertDialogHeader>
                  <AlertDialogTitle>Go back to the built-in version?</AlertDialogTitle>
                  <AlertDialogDescription>Your changes to “{e.title}” are removed and the event shows as it was built into the site.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep my changes</AlertDialogCancel>
                  <AlertDialogAction onClick={async () => {
                    const { error } = await sb().from('church_events').delete().eq('slug', e.slug);
                    if (error) return toast.error(error.message);
                    toast.success('Back to the built-in version.');
                    onSaved(null, e.slug);
                  }}>Use built-in version</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button size="sm" disabled={saving || (!dirty && !isNew)} onClick={save}>{saving && <Loader2 className="animate-spin" />} Save</Button>
        </div>
      </div>
    </div>
  );
}

// ── List ────────────────────────────────────────────────────

export default function EventsAdmin({ builtIn, images }: Props) {
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [editing, setEditing] = React.useState<string | null>(() => (typeof location !== 'undefined' && location.hash.startsWith('#edit/') ? decodeURIComponent(location.hash.slice(6)) : null));
  const [showPast, setShowPast] = React.useState(false);

  React.useEffect(() => {
    sb().from('church_events').select('*').then(({ data, error }) => {
      if (error) toast.error(`Couldn’t load saved events: ${error.message}`);
      setRows((data ?? []) as Row[]);
    });
  }, []);

  const items: Item[] = React.useMemo(() => {
    const byRow = new Map((rows ?? []).map((r) => [r.slug, r]));
    const list: Item[] = builtIn.map((ev) => { const row = byRow.get(ev.slug); return { ev: row && !row.hidden ? { ...row.data, slug: ev.slug } : ev, builtIn: true, row }; });
    for (const r of rows ?? []) if (!builtIn.some((b) => b.slug === r.slug)) list.push({ ev: { ...r.data, slug: r.slug }, builtIn: false, row: r });
    return list.sort((a, b) => first(a.ev).localeCompare(first(b.ev)));
  }, [rows, builtIn]);
  const tags = [...new Set(items.map((i) => i.ev.tag).filter(Boolean))].sort();

  const go = (slug: string | null) => {
    history.pushState(null, '', slug === null ? location.pathname : `#edit/${slug}`);
    setEditing(slug);
    scrollTo({ top: 0 });
  };
  React.useEffect(() => {
    const on = () => setEditing(location.hash.startsWith('#edit/') ? decodeURIComponent(location.hash.slice(6)) : null);
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);

  async function setHidden(it: Item, hidden: boolean) {
    const { data, error } = await sb().from('church_events').upsert({ slug: it.ev.slug, data: it.row?.data ?? it.ev, hidden }).select('*').single();
    if (error) return toast.error(error.message);
    setRows((r) => [...(r ?? []).filter((x) => x.slug !== it.ev.slug), data as Row]);
    toast.success(hidden ? 'Hidden from the website.' : 'Showing on the website again.');
  }
  async function remove(it: Item) {
    const { error } = await sb().from('church_events').delete().eq('slug', it.ev.slug);
    if (error) return toast.error(error.message);
    setRows((r) => (r ?? []).filter((x) => x.slug !== it.ev.slug));
    toast.success('Event deleted.');
  }

  let body: React.ReactNode;
  if (!rows) body = <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;
  else if (editing !== null) {
    const item = editing ? items.find((i) => i.ev.slug === editing) : undefined;
    body = editing && !item
      ? <p className="text-sm">That event wasn’t found. <button className="font-semibold text-primary underline" onClick={() => go(null)}>All events</button></p>
      : <EventEditor key={editing || 'new'} item={item} all={items} images={images} tags={tags} onBack={() => go(null)}
          onSaved={(row, slug) => { setRows((r) => [...(r ?? []).filter((x) => x.slug !== slug), ...(row ? [row] : [])]); go(null); }} />;
  } else {
    const t = today();
    const shown = items.filter((i) => showPast || last(i.ev) >= t);
    body = (
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">Events show on Special Events, the homepage “Coming up”, Announcements and calendars. Changes go live within a minute.</p>
          <label className="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--orange)]" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> Show past events</label>
          <Button onClick={() => go('')}><Plus /> New event</Button>
        </div>
        <ul className="grid gap-2">
          {shown.map((it) => {
            const hidden = !!it.row?.hidden;
            const past = last(it.ev) < t;
            return (
              <li key={it.ev.slug} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card px-4 py-3', (hidden || past) && 'opacity-60')}>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate font-semibold">{it.ev.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {nice(first(it.ev))}{last(it.ev) !== first(it.ev) ? ` – ${nice(last(it.ev))}` : ''} · {it.ev.tag}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {hidden && <Badge variant="outline">Hidden</Badge>}
                  {!it.builtIn && <Badge>Added</Badge>}
                  {it.builtIn && it.row && !hidden && <Badge variant="secondary">Changed</Badge>}
                  {past && <Badge variant="outline">Past</Badge>}
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" variant="outline" onClick={() => go(it.ev.slug)}><Pencil /> Edit</Button>
                  {!hidden && <Button size="sm" variant="ghost" asChild><a href={it.ev.href || `/events/${it.ev.slug}/`} target="_blank" rel="noopener"><Eye /> View</a></Button>}
                  <Button size="sm" variant="ghost" onClick={() => setHidden(it, !hidden)}>{hidden ? <><Eye /> Show</> : <><EyeOff /> Hide</>}</Button>
                  {!it.builtIn && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="text-destructive"><Trash2 /> Delete</Button></AlertDialogTrigger>
                      <AlertDialogContent className="ui">
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete “{it.ev.title}”?</AlertDialogTitle>
                          <AlertDialogDescription>It’s removed from the website and can’t be brought back. To take it down for now, use Hide instead.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep it</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(it)} className="bg-destructive text-white hover:bg-destructive/90">Delete event</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </li>
            );
          })}
          {!shown.length && <li className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">No upcoming events. Add one, or tick “Show past events”.</li>}
        </ul>
      </div>
    );
  }

  return (
    <>
      <div className="ui font-sans text-foreground">{body}</div>
      <Toaster position="top-center" richColors />
    </>
  );
}
