// Admin → Forms (CMS stage 3). Build forms, publish them, read and manage the answers.
// React + shadcn/ui. Forms are saved in Supabase `forms`; answers come from /api/forms/<slug>.
// Address bar: #new, #edit/<slug>, #<slug> (answers).
import '@/styles/ui.css';
import * as React from 'react';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowLeft, ArrowUp, GripVertical, Check, Copy, Download, ExternalLink, Eye, Inbox, Loader2, Pencil, Plus, Trash2,
  Send,
} from 'lucide-react';
import { supabase } from '@/scripts/chat';
import {
  FIELD_TYPES, checkForm, hasOptions, newFieldId, slugify, takesAnswer,
  type CmsForm, type FieldType, type FormField,
} from '@/lib/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Toaster } from '@/components/ui/sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

type Counts = Record<string, { total: number; fresh: number }>;
type Answer = { id: string; created_at: string; data: Record<string, string | string[]>; name: string; phone: string; email: string; status: 'new' | 'done' | 'archived'; note: string; page: string };
type View = { kind: 'list' } | { kind: 'edit'; slug?: string } | { kind: 'answers'; slug: string };

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const sb = () => supabase()!;

// Who is looking: their user id, and whether they see every form (full access / "All forms").
type Me = { id: string; all: boolean };
const MeCtx = React.createContext<Me>({ id: '', all: false });
type Person = { user_id: string; name: string; unit: string; email: string };
let teamCache: PromiseLike<Person[]> | null = null;
const team = () => (teamCache ??= sb().rpc('team_directory').then(({ data }) => (data ?? []) as Person[]));
const canManage = (f: CmsForm, me: Me) => me.all || !f.id || f.created_by === me.id || (f.managers ?? []).includes(me.id);
const canShare = (f: CmsForm, me: Me) => me.all || !f.id || f.created_by === me.id;

/** "Also e-mail": pick team members' emails from the team list instead of typing them. */
function EmailPicker({ current, onAdd }: { current: string; onAdd: (email: string) => void }) {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [q, setQ] = React.useState('');
  React.useEffect(() => { team().then(setPeople); }, []);
  const have = current.toLowerCase().split(',').map((x) => x.trim());
  const hits = people.filter((p) => p.email && !have.includes(p.email.toLowerCase()) && (!q.trim() || `${p.name} ${p.unit} ${p.email}`.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 8);
  const [open, setOpen] = React.useState(false);
  return (
    <div className="relative max-w-md">
      <Input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="➕ Click to pick from the team, or type a name or unit…" aria-label="Add from the team" />
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-lg">
          {hits.map((p) => (
            <li key={p.user_id}><button type="button" className="grid w-full px-3 py-2 text-left text-sm hover:bg-accent" onMouseDown={(e) => e.preventDefault()} onClick={() => { onAdd(p.email); setQ(''); }}>
              <span className="font-semibold">{p.name || p.email}</span><span className="text-xs text-muted-foreground">{[p.unit, p.email].filter(Boolean).join(' · ')}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Share with…": pick team members (search by name, unit or email) who may also manage this form. */
function SharePicker({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const me = React.useContext(MeCtx);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [q, setQ] = React.useState('');
  React.useEffect(() => { team().then(setPeople); }, []);
  const chosen = people.filter((p) => value.includes(p.user_id));
  const [open, setOpen] = React.useState(false);
  const hits = !open ? [] : people.filter((p) => p.user_id !== me.id && !value.includes(p.user_id) && (!q.trim() || `${p.name} ${p.unit} ${p.email}`.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 8);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {!chosen.length && <span className="text-sm text-muted-foreground">Only you{me.all ? '' : ' (and people with full access)'} can see this form and its answers.</span>}
        {chosen.map((p) => (
          <span key={p.user_id} className="inline-flex items-center gap-1 rounded-full border bg-muted/50 py-1 pr-1 pl-3 text-sm">
            {p.name || p.email}{p.unit ? <span className="text-muted-foreground"> · {p.unit}</span> : null}
            {!disabled && <button type="button" className="rounded-full px-1.5 text-muted-foreground hover:bg-accent" aria-label={`Stop sharing with ${p.name}`} onClick={() => onChange(value.filter((x) => x !== p.user_id))}>×</button>}
          </span>
        ))}
      </div>
      {!disabled && (
        <div className="relative max-w-md">
          <Input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="➕ Click to pick from the team, or type a name, unit or email…" aria-label="Share with" />
          {hits.length > 0 && (
            <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-lg">
              {hits.map((p) => (
                <li key={p.user_id}><button type="button" className="grid w-full px-3 py-2 text-left text-sm hover:bg-accent" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange([...value, p.user_id]); setQ(''); }}>
                  <span className="font-semibold">{p.name || p.email}</span><span className="text-xs text-muted-foreground">{[p.unit, p.email].filter(Boolean).join(' · ')}</span>
                </button></li>
              ))}
            </ul>
          )}
          {open && q.trim() && !hits.length && <p className="mt-1 text-xs text-muted-foreground">No one on the team matches. They need an admin login first (Team & access).</p>}
        </div>
      )}
    </div>
  );
}
const blank = (): CmsForm => ({
  id: '', slug: '', title: '', intro: '', published: false,
  fields: [
    { id: newFieldId(), type: 'name', label: 'Your name', required: true },
    { id: newFieldId(), type: 'phone', label: 'Phone / WhatsApp', required: true },
  ],
  settings: { submit: 'Send', success: 'Thank you — we’ve received your answers.', alert: true, sheet: true, email: true },
});
const viewFromHash = (): View => {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'new') return { kind: 'edit' };
  if (h.startsWith('edit/')) return { kind: 'edit', slug: h.slice(5) };
  if (h) return { kind: 'answers', slug: h };
  return { kind: 'list' };
};
const when = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
const show = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(', ') : v ?? '');
const formLink = (slug: string) => `${location.origin}/forms/${slug}/`;

function status(f: CmsForm, n = 0) {
  if (!f.published) return { label: 'Draft', cls: 'bg-muted text-muted-foreground' };
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
  if ((f.settings.closes_at && today > f.settings.closes_at) || (f.settings.max_responses && n >= f.settings.max_responses)) return { label: 'Closed', cls: 'bg-brand-gold/30 text-foreground' };
  return { label: 'Taking answers', cls: 'bg-primary/20 text-foreground' };
}

// ── Form list ───────────────────────────────────────────────

function FormList({ forms, counts, go }: { forms: CmsForm[]; counts: Counts; go: (v: View) => void }) {
  const me = React.useContext(MeCtx);
  const [people, setPeople] = React.useState<Person[]>([]);
  React.useEffect(() => { team().then(setPeople); }, []);
  const nameOf = (id?: string | null) => (id ? people.find((p) => p.user_id === id)?.name || 'a team member' : 'before sharing began');
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">{me.all ? 'You see every form (full access).' : 'Your forms and ones shared with you.'} Build a form, share its link, and the answers arrive here — you get a Telegram alert for each one.</p>
        <Button className="ml-auto" onClick={() => go({ kind: 'edit' })}><Plus /> New form</Button>
      </div>
      {!forms.length ? (
        <Card className="items-center py-12 text-center">
          <CardContent className="grid justify-items-center gap-2">
            <Inbox className="size-8 text-muted-foreground" />
            <p className="font-semibold">No forms yet</p>
            <p className="text-sm text-muted-foreground">Start one for a programme registration, a survey, volunteers sign-up…</p>
            <Button className="mt-2" onClick={() => go({ kind: 'edit' })}><Plus /> New form</Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {forms.map((f) => {
            const c = counts[f.id] ?? { total: 0, fresh: 0 };
            const st = status(f, c.total);
            return (
              <li key={f.id}>
                <Card className="h-full gap-3 py-4">
                  <CardHeader className="px-4">
                    <CardTitle className="text-base leading-snug">{f.title}</CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', st.cls)}>{st.label}</span>
                      <span>/forms/{f.slug}/</span>
                      {f.created_by === me.id ? <span className="text-xs">· Yours</span> : (f.managers ?? []).includes(me.id) ? <span className="text-xs">· Shared with you by {nameOf(f.created_by)}</span> : <span className="text-xs">· Made by {nameOf(f.created_by)}</span>}
                      {!!(f.managers ?? []).length && <span className="text-xs">· Shared with {(f.managers ?? []).length}</span>}
                    </CardDescription>
                    <CardAction>
                      {c.fresh > 0 && <Badge>{c.fresh} new</Badge>}
                    </CardAction>
                  </CardHeader>
                  <CardContent className="mt-auto flex flex-wrap gap-2 px-4">
                    <Button size="sm" onClick={() => go({ kind: 'answers', slug: f.slug })}><Inbox /> Answers ({c.total})</Button>
                    <Button size="sm" variant="outline" onClick={() => go({ kind: 'edit', slug: f.slug })}><Pencil /> Edit</Button>
                    {f.published && <Button size="sm" variant="ghost" asChild><a href={`/forms/${f.slug}/`} target="_blank" rel="noopener"><Eye /> View</a></Button>}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ── Form editor ─────────────────────────────────────────────

function OptionsEditor({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-1.5">
      <Label>Options <span className="font-normal text-muted-foreground">(one per line)</span></Label>
      <Textarea rows={Math.max(3, value.length + 1)} value={value.join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} placeholder={'First option\nSecond option'} />
    </div>
  );
}

function FieldCard({ f, i, n, onChange, onMove, onRemove, onCopy }: {
  f: FormField; i: number; n: number; onChange: (f: FormField) => void; onMove: (d: number) => void; onRemove: () => void; onCopy: () => void;
}) {
  const id = `q-${f.id}`;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: f.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('rounded-xl border bg-card p-4', f.type === 'heading' && 'bg-muted/60', isDragging && 'relative z-10 shadow-xl ring-2 ring-primary/50 opacity-95')}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="Drag to move this question"
          className="-ml-1 grid size-8 cursor-grab touch-none place-items-center rounded-md text-muted-foreground hover:bg-accent active:cursor-grabbing"><GripVertical className="size-4" /></button>
        <Badge variant="secondary">{f.type === 'heading' ? 'Heading' : `Question ${i + 1}`}</Badge>
        <div className="ml-auto flex gap-1">
          <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Move up" disabled={i === 0} onClick={() => onMove(-1)}><ArrowUp /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Move down" disabled={i === n - 1} onClick={() => onMove(1)}><ArrowDown /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Duplicate" onClick={onCopy}><Copy /></Button>
          <Button type="button" size="icon" variant="ghost" className="size-8 text-destructive" aria-label="Remove question" onClick={onRemove}><Trash2 /></Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <div className="grid gap-1.5">
          <Label htmlFor={id}>{f.type === 'heading' ? 'Heading' : 'Question'}</Label>
          <Input id={id} value={f.label} onChange={(e) => onChange({ ...f, label: e.target.value })} placeholder={f.type === 'heading' ? 'e.g. About you' : 'e.g. Which session will you attend?'} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-t`}>Type</Label>
          <NativeSelect id={`${id}-t`} value={f.type} onChange={(e) => {
            const type = e.target.value as FieldType;
            onChange({ ...f, type, options: hasOptions(type) ? (f.options?.length ? f.options : ['Option 1', 'Option 2']) : undefined, required: takesAnswer(type) ? f.required : false });
          }}>
            {FIELD_TYPES.map((t) => <NativeSelectOption key={t.id} value={t.id}>{t.label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor={`${id}-h`}>Help text <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id={`${id}-h`} value={f.help ?? ''} onChange={(e) => onChange({ ...f, help: e.target.value })} placeholder="A short hint under the question" />
        </div>
        {hasOptions(f.type) && <div className="sm:col-span-2"><OptionsEditor value={f.options ?? []} onChange={(options) => onChange({ ...f, options })} /></div>}
        {['text', 'textarea', 'name', 'nominee', 'phone', 'email', 'number'].includes(f.type) && (
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor={`${id}-p`}>Example inside the box <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id={`${id}-p`} value={f.placeholder ?? ''} onChange={(e) => onChange({ ...f, placeholder: e.target.value })} />
          </div>
        )}
        {takesAnswer(f.type) && (
          <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
            <Switch checked={!!f.required} onCheckedChange={(v) => onChange({ ...f, required: v })} /> Required
          </label>
        )}
      </div>
    </li>
  );
}

function FormEditor({ start, existing, onSaved, onBack, onDeleted }: {
  start: CmsForm; existing: CmsForm[]; onSaved: (f: CmsForm) => void; onBack: () => void; onDeleted: (id: string) => void;
}) {
  const meCtx = React.useContext(MeCtx);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setF((y) => {
      const from = y.fields.findIndex((x) => x.id === active.id), to = y.fields.findIndex((x) => x.id === over.id);
      return from < 0 || to < 0 ? y : { ...y, fields: arrayMove(y.fields, from, to) };
    });
  };
  const [f, setF] = React.useState<CmsForm>(start);
  const [slugTouched, setSlugTouched] = React.useState(!!start.id);
  const [saving, setSaving] = React.useState(false);
  const dirty = JSON.stringify(f) !== JSON.stringify(start);
  const set = (p: Partial<CmsForm>) => setF((x) => ({ ...x, ...p }));
  const setS = (p: Partial<CmsForm['settings']>) => setF((x) => ({ ...x, settings: { ...x.settings, ...p } }));
  const setField = (i: number, nf: FormField) => setF((x) => ({ ...x, fields: x.fields.map((y, j) => (j === i ? nf : y)) }));
  const addField = (type: FieldType) => setF((x) => ({ ...x, fields: [...x.fields, { id: newFieldId(), type, label: '', required: false, options: hasOptions(type) ? ['Option 1', 'Option 2'] : undefined }] }));

  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function save(publish?: boolean) {
    const clean: CmsForm = {
      ...f,
      title: f.title.trim(),
      slug: f.slug.trim(),
      published: publish ?? f.published,
      fields: f.fields.map((x) => ({ ...x, label: x.label.trim(), help: x.help?.trim() || undefined, placeholder: x.placeholder?.trim() || undefined, options: hasOptions(x.type) ? (x.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined })),
    };
    const problems = checkForm(clean);
    if (existing.some((x) => x.slug === clean.slug && x.id !== clean.id)) problems.push('Another form already uses that web address.');
    if (problems.length) { toast.error(problems[0]); return; }
    setSaving(true);
    const row = { slug: clean.slug, title: clean.title, intro: clean.intro.trim(), fields: clean.fields, settings: clean.settings, published: clean.published, ...(canShare(clean, meCtx) ? { managers: clean.managers ?? [] } : {}) };
    const q = clean.id ? sb().from('forms').update(row).eq('id', clean.id) : sb().from('forms').insert(row);
    const { data, error } = await q.select('*').single();
    setSaving(false);
    if (error) { toast.error(`Not saved: ${error.message}`); return; }
    toast.success(clean.published ? 'Saved — the form is live.' : 'Saved as a draft.');
    onSaved(data as CmsForm);
  }

  async function remove() {
    const { error } = await sb().from('forms').delete().eq('id', f.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Form deleted.');
    onDeleted(f.id);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => (!dirty || confirm('Leave without saving your changes?')) && onBack()}><ArrowLeft /> All forms</Button>
        <h2 className="font-serif text-2xl">{start.id ? 'Edit form' : 'New form'}</h2>
      </div>

      <Card className="gap-4 py-5">
        <CardContent className="grid gap-4 px-5 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ff-title">Title</Label>
            <Input id="ff-title" value={f.title} placeholder="e.g. Youth Camp 2027 registration"
              onChange={(e) => set({ title: e.target.value, ...(slugTouched ? {} : { slug: slugify(e.target.value) }) })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ff-slug">Web address</Label>
            <div className="flex items-center gap-1 text-sm">
              <span className="shrink-0 text-muted-foreground">dayspringsc.org/forms/</span>
              <Input id="ff-slug" value={f.slug} onChange={(e) => { setSlugTouched(true); set({ slug: slugify(e.target.value) }); }} placeholder="youth-camp-2027" />
            </div>
            {start.id && start.published && f.slug !== start.slug && <p className="text-xs text-destructive">Links already shared with the old address will stop working.</p>}
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ff-intro">Introduction <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="ff-intro" rows={3} value={f.intro} onChange={(e) => set({ intro: e.target.value })} placeholder="What the form is for, dates, anything people should know first." />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-2">
        <h3 className="text-base font-semibold">Questions</h3>
        <p className="text-xs text-muted-foreground">Drag a question by its <GripVertical className="inline size-3.5 align-[-2px]" /> handle to move it, or use the arrows.</p>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={f.fields.map((x) => x.id)} strategy={verticalListSortingStrategy}>
        <ol className="grid gap-3">
          {f.fields.map((x, i) => (
            <FieldCard key={x.id} f={x} i={i} n={f.fields.length}
              onChange={(nf) => setField(i, nf)}
              onMove={(d) => setF((y) => { const a = [...y.fields]; [a[i], a[i + d]] = [a[i + d], a[i]]; return { ...y, fields: a }; })}
              onRemove={() => setF((y) => ({ ...y, fields: y.fields.filter((_, j) => j !== i) }))}
              onCopy={() => setF((y) => { const a = [...y.fields]; a.splice(i + 1, 0, { ...x, id: newFieldId(), label: `${x.label} (copy)` }); return { ...y, fields: a }; })}
            />
          ))}
        </ol>
        </SortableContext>
        </DndContext>
        <div className="flex flex-wrap gap-2 rounded-xl border border-dashed p-3">
          <span className="w-full text-xs font-semibold text-muted-foreground">Add:</span>
          {FIELD_TYPES.map((t) => (
            <Button key={t.id} type="button" variant="outline" size="sm" onClick={() => addField(t.id)}><Plus /> {t.label}</Button>
          ))}
        </div>
      </div>

      <Card className="gap-4 py-5">
        <CardHeader className="px-5"><CardTitle className="text-base">Who can manage it</CardTitle><CardDescription>People you add can edit this form and see its answers, and get a Telegram alert for each answer. They need an admin login.</CardDescription></CardHeader>
        <CardContent className="px-5">
          <SharePicker value={f.managers ?? []} onChange={(v) => setF((x) => ({ ...x, managers: v }))} disabled={!canShare(f, meCtx)} />
          {!canShare(f, meCtx) && <p className="mt-2 text-xs text-muted-foreground">Only the person who made this form can change who it’s shared with.</p>}
        </CardContent>
      </Card>
      <Card className="gap-4 py-5">
        <CardHeader className="px-5"><CardTitle className="text-base">After someone sends it</CardTitle></CardHeader>
        <CardContent className="grid gap-4 px-5 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="ff-submit">Button text</Label>
            <Input id="ff-submit" value={f.settings.submit ?? ''} onChange={(e) => setS({ submit: e.target.value })} placeholder="Send" />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ff-success">Thank-you message</Label>
            <Textarea id="ff-success" rows={2} value={f.settings.success ?? ''} onChange={(e) => setS({ success: e.target.value })} />
          </div>
          {([['alert', 'Telegram alert', 'To you, the people it’s shared with, and anyone with “All form responses” ticked.'], ['sheet', 'Copy to the Google Sheet', 'A tab called “Form · <title>” in Dayspring Website Responses.'], ['email', 'E-mail copy', 'To the church e-mail, and the addresses below.']] as const).map(([k, l, d]) => (
            <label key={k} className="flex items-start gap-3 rounded-lg border p-3">
              <Switch checked={f.settings[k] !== false} onCheckedChange={(v) => setS({ [k]: v })} className="mt-0.5" />
              <span className="grid gap-0.5"><span className="text-sm font-semibold">{l}</span><span className="text-xs text-muted-foreground">{d}</span></span>
            </label>
          ))}
          <label className="flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
            <Switch checked={f.settings.one_per_phone === true} onCheckedChange={(v) => setS({ one_per_phone: v || undefined })} className="mt-0.5" />
            <span className="grid gap-0.5">
              <span className="text-sm font-semibold">One answer per person</span>
              <span className="text-xs text-muted-foreground">{f.settings.one_by === 'email' ? 'Each email address can answer once (capital letters don’t matter). Needs an Email question set to required.' : 'Each phone number can answer once (0803…, +234 803… count as the same). Needs a Phone question set to required.'}</span>
              {f.settings.one_per_phone && (
                <span className="mt-1 inline-flex w-fit rounded-lg border p-0.5 text-xs" onClick={(e) => e.preventDefault()}>
                  {(['phone', 'email'] as const).map((k) => (
                    <button key={k} type="button" onClick={() => setS({ one_by: k === 'phone' ? undefined : 'email' })}
                      className={cn('rounded-md px-3 py-1', (f.settings.one_by ?? 'phone') === k ? 'bg-primary/20 font-semibold' : 'text-muted-foreground')}>
                      Check by {k === 'phone' ? 'phone number' : 'email'}
                    </button>
                  ))}
                </span>
              )}
              {f.settings.one_per_phone && !f.fields.some((x) => x.type === (f.settings.one_by === 'email' ? 'email' : 'phone') && x.required) && <span className="text-xs font-semibold text-destructive">{f.settings.one_by === 'email' ? 'Add a required Email question, or this can’t work.' : 'Add a required Phone / WhatsApp question, or this can’t work.'}</span>}
            </span>
          </label>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ff-notify">Also e-mail <span className="font-normal text-muted-foreground">(optional, separate with commas)</span></Label>
            <p className="text-xs text-amber-700">These people receive <b>every answer</b> to this form, including names and phone numbers. Only add organisers — never the people filling the form.</p>
            <Input id="ff-notify" value={f.settings.notify ?? ''} onChange={(e) => setS({ notify: e.target.value })} placeholder="youth@example.com, coordinator@example.com" />
            <EmailPicker current={f.settings.notify ?? ''} onAdd={(em) => setS({ notify: [...(f.settings.notify ?? '').split(',').map((x) => x.trim()).filter(Boolean), em].join(', ') })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ff-close">Close on <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="ff-close" type="date" value={f.settings.closes_at ?? ''} onChange={(e) => setS({ closes_at: e.target.value || undefined })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ff-max">Stop after this many answers <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="ff-max" inputMode="numeric" value={f.settings.max_responses ?? ''} onChange={(e) => setS({ max_responses: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur">
        <span className={cn('text-sm', dirty ? 'font-semibold' : 'text-muted-foreground')}>{dirty ? 'Unsaved changes' : f.published ? 'Live' : 'Draft'}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {f.id && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="text-destructive"><Trash2 /> Delete</Button></AlertDialogTrigger>
              <AlertDialogContent className="ui">
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete “{f.title}”?</AlertDialogTitle>
                  <AlertDialogDescription>The form and <b>all its answers</b> are deleted for good, and its link stops working. Copies already in the Google Sheet stay. To stop new answers but keep them, switch it to Draft instead.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete form and answers</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {f.published
            ? <><Button variant="outline" size="sm" disabled={saving} onClick={() => save(false)}>Unpublish</Button><Button size="sm" disabled={saving || !dirty} onClick={() => save(true)}>{saving && <Loader2 className="animate-spin" />} Save</Button></>
            : <><Button variant="outline" size="sm" disabled={saving} onClick={() => save(false)}>Save draft</Button><Button size="sm" disabled={saving} onClick={() => save(true)}>{saving && <Loader2 className="animate-spin" />} Publish</Button></>}
        </div>
      </div>
    </div>
  );
}

// ── Answers ─────────────────────────────────────────────────

// ── Results (like Google Forms "Summary" and "Question") ─────────
// Names are grouped loosely so "Bro Banji", "bro. banji" and "Banji" count as one person; the
// spelling used most often is shown. Titles (Bro, Sis, Deacon…) are ignored only for grouping.
const TITLES = /^(bro|brother|sis|sister|sist|mr|mrs|miss|ms|dcn|deacon|deaconess|dcns|pastor|pst|evang|evangelist|prophet|prophetess|snr|senior|apostle|elder|mother|mummy|daddy|baba|mama|dr|engr|prof|lady|leader|capt|captain|cherub|seraph)\.?$/;
const groupKey = (v: string) => {
  const w = v.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  while (w.length > 1 && TITLES.test(w[0])) w.shift();
  return w.join(' ');
};
const TALLY = new Set(['nominee', 'name', 'select', 'radio', 'yesno', 'checkboxes']);

type Tally = { label: string; n: number; who: Answer[] };
function tally(rows: Answer[], id: string, loose: boolean): Tally[] {
  const m = new Map<string, { names: Map<string, number>; n: number; who: Answer[] }>();
  for (const a of rows) {
    const v = a.data[id];
    const vals = (Array.isArray(v) ? v : [v]).map((x) => String(x ?? '').trim()).filter(Boolean);
    for (const x of vals) {
      const k = loose ? groupKey(x) || x.toLowerCase() : x;
      const e = m.get(k) ?? { names: new Map<string, number>(), n: 0, who: [] as Answer[] };
      e.n++; e.who.push(a); e.names.set(x, (e.names.get(x) ?? 0) + 1);
      m.set(k, e);
    }
  }
  return [...m.values()].map((e) => ({ label: [...e.names.entries()].sort((a, b) => b[1] - a[1])[0][0], n: e.n, who: e.who })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

function Bars({ items, total, top }: { items: Tally[]; total: number; top?: boolean }) {
  const [all, setAll] = React.useState(false);
  const [openK, setOpenK] = React.useState('');
  const max = items[0]?.n || 1;
  const shown = all ? items : items.slice(0, 10);
  return (
    <div className="grid gap-1.5">
      {shown.map((t, i) => (
        <div key={t.label}>
          <button type="button" onClick={() => setOpenK(openK === t.label ? '' : t.label)} className="grid w-full grid-cols-[minmax(8rem,14rem)_1fr_auto] items-center gap-3 text-left text-sm">
            <span className={cn('truncate', i === 0 && top && 'font-semibold')}>{i === 0 && top && t.n > (items[1]?.n ?? 0) ? '🏆 ' : ''}{t.label}</span>
            <span className="h-3 rounded-full bg-muted"><span className={cn('block h-3 rounded-full', i === 0 ? 'bg-primary' : 'bg-primary/50')} style={{ width: `${(t.n / max) * 100}%` }} /></span>
            <span className="tabular-nums text-muted-foreground">{t.n} · {Math.round((t.n / total) * 100)}%</span>
          </button>
          {openK === t.label && <p className="mt-1 mb-2 pl-2 text-xs text-muted-foreground">Chosen by: {t.who.map((a) => a.name || a.phone || 'someone').join(', ')}</p>}
        </div>
      ))}
      {items.length > 10 && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setAll(!all)}>{all ? 'Show top 10' : `Show all ${items.length}`}</Button>}
      {top && items.length > 1 && items[0].n === items[1].n && <p className="text-xs text-amber-700">Tie at the top — {items.filter((t) => t.n === items[0].n).map((t) => t.label).join(', ')}.</p>}
    </div>
  );
}

function Summary({ rows, asked }: { rows: Answer[]; asked: FormField[] }) {
  const days = new Map<string, number>();
  rows.forEach((a) => { const d = a.created_at.slice(0, 10); days.set(d, (days.get(d) ?? 0) + 1); });
  const dayList = [...days.entries()].sort();
  const dmax = Math.max(1, ...days.values());
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="py-4"><p className="text-sm text-muted-foreground">Responses</p><p className="text-3xl font-semibold tabular-nums">{rows.length}</p></CardContent></Card>
        <Card><CardContent className="py-4"><p className="text-sm text-muted-foreground">First</p><p className="font-medium">{sorted[0] ? when(sorted[0].created_at) : '—'}</p></CardContent></Card>
        <Card><CardContent className="py-4"><p className="text-sm text-muted-foreground">Latest</p><p className="font-medium">{sorted.at(-1) ? when(sorted.at(-1)!.created_at) : '—'}</p></CardContent></Card>
      </div>
      {dayList.length > 1 && (
        <Card><CardContent className="grid gap-2 py-4">
          <p className="font-semibold">Responses per day</p>
          <div className="flex h-24 items-end gap-1">{dayList.map(([d, n]) => <div key={d} title={`${d}: ${n}`} className="flex-1 rounded-t bg-primary/60" style={{ height: `${(n / dmax) * 100}%` }} />)}</div>
          <p className="flex justify-between text-xs text-muted-foreground"><span>{dayList[0][0]}</span><span>{dayList.at(-1)![0]}</span></p>
        </CardContent></Card>
      )}
      {asked.map((f) => {
        const answered = rows.filter((a) => show(a.data[f.id]).trim());
        return (
          <Card key={f.id}><CardContent className="grid gap-3 py-4">
            <div><p className="font-semibold">{f.label}</p><p className="text-xs text-muted-foreground">{answered.length} of {rows.length} answered</p></div>
            {!answered.length ? <p className="text-sm text-muted-foreground">No answers yet.</p>
              : TALLY.has(f.type) ? <Bars items={tally(answered, f.id, f.type === 'nominee' || f.type === 'name')} total={answered.length} top={f.type === 'nominee'} />
              : f.type === 'number' ? (() => { const ns = answered.map((a) => Number(show(a.data[f.id]))).filter((n) => !isNaN(n)); const sum = ns.reduce((x, y) => x + y, 0); return <p className="text-sm">Total <b>{sum}</b> · Average <b>{ns.length ? (sum / ns.length).toFixed(1) : '—'}</b> · Lowest <b>{Math.min(...ns)}</b> · Highest <b>{Math.max(...ns)}</b></p>; })()
              : <TextList rows={answered} id={f.id} />}
          </CardContent></Card>
        );
      })}
    </div>
  );
}

function TextList({ rows, id }: { rows: Answer[]; id: string }) {
  const [all, setAll] = React.useState(false);
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <div className="grid gap-1.5">
      {shown.map((a) => <p key={a.id} className="rounded-md bg-muted/60 px-3 py-2 text-sm whitespace-pre-wrap">{show(a.data[id])}<span className="ml-2 text-xs text-muted-foreground">— {a.name || a.phone || when(a.created_at)}</span></p>)}
      {rows.length > 6 && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</Button>}
    </div>
  );
}

function ByQuestion({ rows, asked }: { rows: Answer[]; asked: FormField[] }) {
  const [id, setId] = React.useState(asked[0]?.id ?? '');
  const f = asked.find((x) => x.id === id);
  return (
    <div className="grid gap-3">
      <select className="w-full max-w-md rounded-md border bg-background px-3 py-2 text-sm" value={id} onChange={(e) => setId(e.target.value)} aria-label="Question">
        {asked.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
      {f && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th className="px-3 py-2">Answer</th><th className="px-3 py-2">From</th><th className="px-3 py-2">When</th></tr></thead>
            <tbody>{[...rows].sort((a, b) => show(a.data[id]).localeCompare(show(b.data[id]))).map((a) => (
              <tr key={a.id} className="border-t"><td className="px-3 py-2 whitespace-pre-wrap">{show(a.data[id]) || '—'}</td><td className="px-3 py-2">{a.name || a.phone || '—'}</td><td className="px-3 py-2 text-muted-foreground">{when(a.created_at)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Grid({ rows, asked }: { rows: Answer[]; asked: FormField[] }) {
  return (
    <div className="max-h-[70vh] overflow-auto rounded-xl border bg-card">
      <table className="text-sm">
        <thead className="sticky top-0 bg-card"><tr className="text-left text-muted-foreground"><th className="px-3 py-2 whitespace-nowrap">Received</th>{asked.map((f) => <th key={f.id} className="px-3 py-2 whitespace-nowrap">{f.label}</th>)}<th className="px-3 py-2">Status</th></tr></thead>
        <tbody>{rows.map((a) => (
          <tr key={a.id} className="border-t"><td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{when(a.created_at)}</td>{asked.map((f) => <td key={f.id} className="px-3 py-2 align-top">{show(a.data[f.id]) || '—'}</td>)}<td className="px-3 py-2">{a.status}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function Answers({ form, onBack, onEdit, onCount }: { form: CmsForm; onBack: () => void; onEdit: () => void; onCount: () => void }) {
  const [rows, setRows] = React.useState<Answer[] | null>(null);
  const [filter, setFilter] = React.useState<'open' | 'all' | 'archived'>('all');
  const [view, setView] = React.useState<'summary' | 'question' | 'table' | 'each'>('summary');
  const [q, setQ] = React.useState('');
  const [openId, setOpenId] = React.useState('');
  const asked = form.fields.filter((f) => takesAnswer(f.type));

  const load = React.useCallback(async () => {
    const { data, error } = await sb().from('form_responses').select('*').eq('form_id', form.id).order('created_at', { ascending: false }).limit(2000);
    if (error) { toast.error(error.message); setRows([]); return; }
    setRows(data as Answer[]);
  }, [form.id]);
  React.useEffect(() => { load(); }, [load]);

  async function update(a: Answer, p: Partial<Answer>) {
    setRows((r) => r!.map((x) => (x.id === a.id ? { ...x, ...p } : x)));
    const { error } = await sb().from('form_responses').update(p).eq('id', a.id);
    if (error) { toast.error(error.message); load(); } else onCount();
  }
  async function remove(a: Answer) {
    const { error } = await sb().from('form_responses').delete().eq('id', a.id);
    if (error) { toast.error(error.message); return; }
    setRows((r) => r!.filter((x) => x.id !== a.id));
    onCount();
  }
  const [resending, setResending] = React.useState(false);
  async function resend() {
    if (!rows?.length) return;
    if (!confirm(`Rewrite this form's Google Sheet tab with all ${rows.length} answers? Old rows there are replaced, so nothing is doubled.`)) return;
    const email = confirm(`Also email the ${list.length} answer${list.length === 1 ? '' : 's'} shown here to the church inbox?\n\nOK = yes, Cancel = Sheet only.`);
    setResending(true);
    try {
      const { data: s } = await sb().auth.getSession();
      const res = await fetch('/api/admin/forms-resend', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: JSON.stringify({ slug: form.slug, ids: list.map((a) => a.id), email }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) { toast.error(out.error || 'Couldn’t resend.'); return; }
      if (out.sheet === 'secret') toast.error('The Sheet script needs SECRET in its Script Properties (same as SHEETS_SYNC_SECRET).');
      else if (out.sheet === 'failed') toast.error('The Sheet didn’t answer — is the latest forms script deployed?');
      else if (out.sheet === 'ok') toast.success(`Sheet rewritten with ${out.sheetRows} answers.`);
      if (email) toast.success(`Emailed ${out.sent} of ${out.total}.`);
    } finally { setResending(false); }
  }
  function resultsCsv() {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const out: string[][] = [['Question', 'Answer', 'Count', '% of answers']];
    asked.filter((f) => TALLY.has(f.type)).forEach((f) => {
      const ans = list.filter((a) => show(a.data[f.id]).trim());
      tally(ans, f.id, f.type === 'nominee' || f.type === 'name').forEach((t) => out.push([f.label, t.label, String(t.n), String(Math.round((t.n / ans.length) * 100))]));
    });
    const blob = new Blob(['\ufeff' + out.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${form.slug}-results.csv`;
    link.click();
  }
  function csv() {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const head = ['Received', ...asked.map((f) => f.label), 'Status', 'Note', 'Page'];
    const body = (rows ?? []).map((a) => [when(a.created_at), ...asked.map((f) => show(a.data[f.id])), a.status, a.note, a.page]);
    const blob = new Blob(['﻿' + [head, ...body].map((r) => r.map((x) => cell(String(x))).join(',')).join('\n')], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${form.slug}-answers.csv`;
    link.click();
  }

  const list = (rows ?? [])
    .filter((a) => (filter === 'all' ? true : filter === 'archived' ? a.status === 'archived' : a.status !== 'archived'))
    .filter((a) => !q || JSON.stringify(a.data).toLowerCase().includes(q.toLowerCase()) || a.note.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft /> All forms</Button>
        <h2 className="font-serif text-2xl">{form.title}</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          {form.published && (
            <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(formLink(form.slug)).then(() => toast.success('Link copied — paste it in WhatsApp.'))}><Copy /> Copy link</Button>
          )}
          {form.published && <Button variant="ghost" size="sm" asChild><a href={`/forms/${form.slug}/`} target="_blank" rel="noopener"><ExternalLink /> Open</a></Button>}
          <Button variant="outline" size="sm" onClick={onEdit}><Pencil /> Edit form</Button>
          <Button variant="outline" size="sm" disabled={!rows?.length} onClick={csv}><Download /> CSV</Button>
          {asked.some((f) => TALLY.has(f.type)) && <Button variant="outline" size="sm" disabled={!rows?.length} onClick={resultsCsv}><Download /> Results CSV</Button>}
          <Button variant="outline" size="sm" disabled={!rows?.length || resending} onClick={resend}><Send /> {resending ? 'Sending…' : 'Resend to Sheet & email'}</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5">
          {(['open', 'all', 'archived'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={cn('rounded-md px-3 py-1.5 text-sm', filter === k ? 'bg-primary/20 font-semibold' : 'text-muted-foreground hover:bg-accent')}>
              {{ open: 'To see to', all: 'All', archived: 'Archived' }[k]}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-lg border p-0.5">
          {(['summary', 'question', 'table', 'each'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setView(k)} className={cn('rounded-md px-3 py-1.5 text-sm', view === k ? 'bg-primary/20 font-semibold' : 'text-muted-foreground hover:bg-accent')}>
              {{ summary: 'Summary', question: 'Question', table: 'Table', each: 'Individual' }[k]}
            </button>
          ))}
        </div>
        <Input className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search answers" aria-label="Search answers" />
        <span className="ml-auto text-sm text-muted-foreground">{rows ? `${list.length} of ${rows.length}` : ''}</span>
      </div>

      {!rows ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading answers…</p>
      ) : !list.length ? (
        <Card className="py-10 text-center"><CardContent className="text-sm text-muted-foreground">{rows.length ? 'Nothing here with this filter.' : 'No answers yet. Share the link to start receiving them.'}</CardContent></Card>
      ) : view === 'summary' ? <Summary rows={list} asked={asked} />
        : view === 'question' ? <ByQuestion rows={list} asked={asked} />
        : view === 'table' ? <Grid rows={list} asked={asked} />
        : (
        <ul className="grid gap-2">
          {list.map((a) => {
            const open = openId === a.id;
            const summary = a.name || show(a.data[asked[0]?.id]) || 'Answer';
            return (
              <li key={a.id} className={cn('rounded-xl border bg-card', a.status === 'new' && 'border-primary/60')}>
                <button type="button" onClick={() => setOpenId(open ? '' : a.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left">
                  {a.status === 'new' && <span className="size-2 rounded-full bg-primary" aria-label="New" />}
                  <span className="font-semibold">{summary}</span>
                  {a.phone && <span className="text-sm text-muted-foreground">{a.phone}</span>}
                  <span className="ml-auto text-xs text-muted-foreground">{when(a.created_at)}</span>
                </button>
                {open && (
                  <div className="grid gap-3 border-t px-4 py-3">
                    <dl className="grid gap-2 sm:grid-cols-[12rem_1fr]">
                      {asked.map((f) => (
                        <React.Fragment key={f.id}>
                          <dt className="text-sm text-muted-foreground">{f.label}</dt>
                          <dd className="text-sm whitespace-pre-wrap">{show(a.data[f.id]) || '—'}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`note-${a.id}`}>Team note</Label>
                      <Textarea id={`note-${a.id}`} rows={2} defaultValue={a.note} onBlur={(e) => e.target.value !== a.note && update(a, { note: e.target.value })} placeholder="e.g. Called on Monday, coming with 2 friends" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {a.phone && <Button size="sm" variant="outline" asChild><a href={`https://wa.me/${a.phone.replace(/\D/g, '').replace(/^0/, '234')}`} target="_blank" rel="noopener">WhatsApp</a></Button>}
                      {a.phone && <Button size="sm" variant="outline" asChild><a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}>Call</a></Button>}
                      {a.status !== 'done' && <Button size="sm" onClick={() => update(a, { status: 'done' })}><Check /> Done</Button>}
                      {a.status !== 'new' && <Button size="sm" variant="ghost" onClick={() => update(a, { status: 'new' })}>Mark as new</Button>}
                      {a.status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => update(a, { status: 'archived' })}>Archive</Button>}
                      <AlertDialog>
                        <AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="ml-auto text-destructive"><Trash2 /> Delete</Button></AlertDialogTrigger>
                        <AlertDialogContent className="ui">
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete this answer?</AlertDialogTitle>
                            <AlertDialogDescription>It’s removed from admin for good (any Google Sheet copy stays). Archive it instead to keep it out of the way.</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep it</AlertDialogCancel>
                            <AlertDialogAction onClick={() => remove(a)} className="bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────

export default function FormsAdmin() {
  const [forms, setForms] = React.useState<CmsForm[] | null>(null);
  const [me, setMe] = React.useState<Me>({ id: '', all: false });
  const [counts, setCounts] = React.useState<Counts>({});
  const [view, setView] = React.useState<View>(() => (typeof location !== 'undefined' ? viewFromHash() : { kind: 'list' }));

  const loadCounts = React.useCallback(async () => {
    const { data } = await sb().rpc('form_counts');
    setCounts(Object.fromEntries(((data ?? []) as { form_id: string; total: number; fresh: number }[]).map((r) => [r.form_id, { total: Number(r.total), fresh: Number(r.fresh) }])));
  }, []);
  React.useEffect(() => {
    (async () => {
      const [{ data: u }, { data: acc }] = await Promise.all([sb().auth.getUser(), sb().rpc('my_access')]);
      const who: Me = { id: u.user?.id ?? '', all: !!acc?.owner || (acc?.sections ?? []).includes('forms') };
      setMe(who);
      const { data, error } = await sb().from('forms').select('*').order('updated_at', { ascending: false });
      if (error) toast.error(`Couldn’t load forms: ${error.message}`);
      // Published forms are readable by anyone (to fill them in), so keep only the ones this person manages.
      setForms(((data ?? []) as CmsForm[]).filter((f) => canManage(f, who)));
      loadCounts();
    })();
    const onHash = () => setView(viewFromHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [loadCounts]);

  const go = (v: View) => {
    const h = v.kind === 'list' ? '' : v.kind === 'answers' ? v.slug : v.slug ? `edit/${v.slug}` : 'new';
    history.pushState(null, '', h ? `#${h}` : location.pathname);
    setView(v);
    scrollTo({ top: 0 });
  };

  let body: React.ReactNode;
  if (!forms) body = <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;
  else if (view.kind === 'list') body = <FormList forms={forms} counts={counts} go={go} />;
  else {
    const form = 'slug' in view && view.slug ? forms.find((f) => f.slug === view.slug) : undefined;
    if ('slug' in view && view.slug && !form) body = <p className="text-sm">That form wasn’t found. <button className="font-semibold text-primary underline" onClick={() => go({ kind: 'list' })}>All forms</button></p>;
    else if (view.kind === 'edit')
      body = (
        <FormEditor key={form?.id ?? 'new'} start={form ?? blank()} existing={forms} onBack={() => go({ kind: 'list' })}
          onSaved={(saved) => { setForms((fs) => [saved, ...fs!.filter((x) => x.id !== saved.id)]); go({ kind: 'answers', slug: saved.slug }); }}
          onDeleted={(id) => { setForms((fs) => fs!.filter((x) => x.id !== id)); go({ kind: 'list' }); }} />
      );
    else body = <Answers form={form!} onBack={() => go({ kind: 'list' })} onEdit={() => go({ kind: 'edit', slug: form!.slug })} onCount={loadCounts} />;
  }

  return (
    <MeCtx.Provider value={me}>
      <div className="ui font-sans text-foreground">{body}</div>
      <Toaster position="top-center" richColors />
    </MeCtx.Provider>
  );
}
