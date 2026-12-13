// Admin → Menu: the top menu (computers), the phone menu, and the Special Events dropdown option.
// Saved in `site_settings` (keys nav, drawer, menu_options); live within a minute. React + shadcn/ui.
import '@/styles/ui.css';
import * as React from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { supabase } from '@/scripts/chat';
import type { NavItem, DrawerItem } from '@/data/site';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';

type Section = { title: string; compact?: boolean; items: DrawerItem[] };
type Options = { autoEvents: boolean; autoEventsCount: number };
type Props = { defaults: { nav: NavItem[]; drawer: Section[]; menu_options: Options }; icons: string[] };

const sb = () => supabase()!;
const okHref = (h: string) => /^(\/|https?:\/\/|tel:|mailto:|#)/.test(h.trim());
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function Mover({ i, n, onMove, onRemove, what }: { i: number; n: number; onMove: (d: number) => void; onRemove: () => void; what: string }) {
  return (
    <div className="flex gap-1">
      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Move ${what} up`} disabled={i === 0} onClick={() => onMove(-1)}><ArrowUp /></Button>
      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Move ${what} down`} disabled={i === n - 1} onClick={() => onMove(1)}><ArrowDown /></Button>
      <Button type="button" size="icon" variant="ghost" className="size-8 text-destructive" aria-label={`Remove ${what}`} onClick={onRemove}><Trash2 /></Button>
    </div>
  );
}
const moved = <T,>(a: T[], i: number, d: number) => { const n = [...a]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; };

function LinkRow({ label, href, external, onChange, extra }: { label: string; href: string; external?: boolean; onChange: (p: { label?: string; href?: string; external?: boolean }) => void; extra?: React.ReactNode }) {
  const bad = href.trim() && !okHref(href);
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_1.3fr_auto] sm:items-end">
      <div className="grid gap-1"><Label className="text-xs">Text</Label><Input value={label} onChange={(e) => onChange({ label: e.target.value })} /></div>
      <div className="grid gap-1"><Label className="text-xs">Goes to</Label><Input value={href} aria-invalid={!!bad} onChange={(e) => onChange({ href: e.target.value })} placeholder="/page/ or https://…" /></div>
      <label className="flex items-center gap-2 pb-2 text-xs font-semibold"><Switch checked={!!external} onCheckedChange={(v) => onChange({ external: v })} /> New tab</label>
      {extra}
      {bad && <p className="text-xs text-destructive sm:col-span-full">Start with / for a page on this site, or https:// for another website.</p>}
    </div>
  );
}

export default function MenuAdmin({ defaults, icons }: Props) {
  const [saved, setSaved] = React.useState<{ nav?: NavItem[]; drawer?: Section[]; menu_options?: Options } | null>(null);
  const [nav, setNav] = React.useState<NavItem[]>(defaults.nav);
  const [drawer, setDrawer] = React.useState<Section[]>(defaults.drawer);
  const [opts, setOpts] = React.useState<Options>(defaults.menu_options);
  const [saving, setSaving] = React.useState(false);
  const [tab, setTab] = React.useState<'top' | 'phone'>('top');

  const base = React.useMemo(() => ({
    nav: saved?.nav?.length ? saved.nav : defaults.nav,
    drawer: saved?.drawer?.length ? saved.drawer : defaults.drawer,
    opts: { ...defaults.menu_options, ...(saved?.menu_options ?? {}) },
  }), [saved, defaults]);
  const dirty = !same(nav, base.nav) || !same(drawer, base.drawer) || !same(opts, base.opts);

  React.useEffect(() => {
    sb().from('site_settings').select('key, value').in('key', ['nav', 'drawer', 'menu_options']).then(({ data, error }) => {
      if (error) toast.error(`Couldn’t load the saved menu: ${error.message}`);
      const v = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
      setSaved(v);
    });
  }, []);
  React.useEffect(() => { setNav(base.nav); setDrawer(base.drawer); setOpts(base.opts); }, [base]);
  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function save() {
    const cleanNav = nav.filter((n) => n.label.trim()).map((n) => ({ label: n.label.trim(), href: n.href.trim(), ...(n.external ? { external: true } : {}), ...(n.children?.length ? { children: n.children.filter((c) => c.label.trim() && c.href.trim()).map((c) => ({ label: c.label.trim(), href: c.href.trim(), ...(c.external ? { external: true } : {}) })) } : {}) }));
    const cleanDrawer = drawer.filter((g) => g.title.trim()).map((g) => ({ title: g.title.trim(), ...(g.compact ? { compact: true } : {}), items: g.items.filter((it) => it.label.trim() && it.href.trim()).map((it) => ({ label: it.label.trim(), href: it.href.trim(), ...(it.note?.trim() ? { note: it.note.trim() } : {}), ...(it.icon ? { icon: it.icon } : {}), ...(it.external ? { external: true } : {}) })) }));
    const all = [...cleanNav.flatMap((n) => [n, ...(n.children ?? [])]), ...cleanDrawer.flatMap((g) => g.items)];
    const bad = all.find((x) => !okHref(x.href));
    if (bad) return toast.error(`Check the link for “${bad.label}”.`);
    if (!cleanNav.length) return toast.error('The top menu needs at least one item.');
    setSaving(true);
    const { error } = await sb().from('site_settings').upsert([
      { key: 'nav', value: cleanNav },
      { key: 'drawer', value: cleanDrawer },
      { key: 'menu_options', value: { autoEvents: opts.autoEvents, autoEventsCount: Math.min(8, Math.max(1, Number(opts.autoEventsCount) || 4)) } },
    ]);
    setSaving(false);
    if (error) return toast.error(`Not saved: ${error.message}`);
    setSaved({ nav: cleanNav, drawer: cleanDrawer, menu_options: opts });
    toast.success('Saved — the menu updates within about a minute.');
  }

  async function reset() {
    if (!confirm('Put both menus back to how they were built? Your saved menu changes are removed.')) return;
    const { error } = await sb().from('site_settings').delete().in('key', ['nav', 'drawer', 'menu_options']);
    if (error) return toast.error(error.message);
    setSaved({});
    toast.success('Back to the built-in menus.');
  }

  if (!saved) return <p className="ui flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;

  return (
    <>
      <div className="ui grid gap-4 font-sans text-foreground">
        <div className="inline-flex w-fit rounded-lg border p-0.5">
          {(['top', 'phone'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={cn('rounded-md px-4 py-2 text-sm', tab === k ? 'bg-primary/20 font-semibold' : 'text-muted-foreground hover:bg-accent')}>
              {k === 'top' ? 'Top menu (computers)' : 'Phone menu'}
            </button>
          ))}
        </div>

        {tab === 'top' ? (
          <>
            <Card className="gap-3 py-4">
              <CardContent className="flex flex-wrap items-center gap-4 px-5">
                <label className="flex items-center gap-3 text-sm font-semibold">
                  <Switch checked={opts.autoEvents} onCheckedChange={(v) => setOpts((o) => ({ ...o, autoEvents: v }))} />
                  Fill the “Special Events” dropdown with the next events automatically
                </label>
                {opts.autoEvents && (
                  <label className="flex items-center gap-2 text-sm">How many
                    <Input className="w-20" inputMode="numeric" value={opts.autoEventsCount} onChange={(e) => setOpts((o) => ({ ...o, autoEventsCount: Number(e.target.value.replace(/\D/g, '')) || 0 }))} />
                  </label>
                )}
                <p className="basis-full text-xs text-muted-foreground">Either way, links to events that are hidden or removed in Admin → Special events disappear from the menu.</p>
              </CardContent>
            </Card>
            {nav.map((item, i) => (
              <Card key={i} className="gap-3 py-4">
                <CardHeader className="px-5">
                  <CardTitle className="text-base">{item.label || 'New menu item'}</CardTitle>
                  <CardDescription>{item.children?.length ? `Dropdown with ${item.children.length} links` : 'Single link'}</CardDescription>
                  <CardAction><Mover what={item.label} i={i} n={nav.length} onMove={(d) => setNav(moved(nav, i, d))} onRemove={() => setNav(nav.filter((_, j) => j !== i))} /></CardAction>
                </CardHeader>
                <CardContent className="grid gap-3 px-5">
                  <LinkRow label={item.label} href={item.href} external={item.external} onChange={(p) => setNav(nav.map((x, j) => (j === i ? { ...x, ...p } : x)))} />
                  {opts.autoEvents && item.href.replace(/\/$/, '') === '/events'
                    ? <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">This dropdown is filled automatically with the next {opts.autoEventsCount || 4} events.</p>
                    : (
                      <div className="grid gap-2 rounded-xl border border-dashed p-3">
                        <p className="text-xs font-semibold text-muted-foreground">Dropdown links {item.children?.length ? '' : '(none — this is a single link)'}</p>
                        {(item.children ?? []).map((c, k) => (
                          <div key={k} className="grid gap-2 rounded-lg bg-muted/50 p-2 sm:grid-cols-[1fr_auto] sm:items-end">
                            <LinkRow label={c.label} href={c.href} external={c.external} onChange={(p) => setNav(nav.map((x, j) => (j === i ? { ...x, children: x.children!.map((y, m) => (m === k ? { ...y, ...p } : y)) } : x)))} />
                            <Mover what={c.label} i={k} n={item.children!.length} onMove={(d) => setNav(nav.map((x, j) => (j === i ? { ...x, children: moved(x.children!, k, d) } : x)))} onRemove={() => setNav(nav.map((x, j) => (j === i ? { ...x, children: x.children!.filter((_, m) => m !== k) } : x)))} />
                          </div>
                        ))}
                        <div><Button type="button" size="sm" variant="outline" onClick={() => setNav(nav.map((x, j) => (j === i ? { ...x, children: [...(x.children ?? []), { label: '', href: '' }] } : x)))}><Plus /> Add a dropdown link</Button></div>
                      </div>
                    )}
                </CardContent>
              </Card>
            ))}
            <div><Button type="button" variant="outline" onClick={() => setNav([...nav, { label: '', href: '' }])}><Plus /> Add a menu item</Button></div>
          </>
        ) : (
          <>
            {drawer.map((g, i) => (
              <Card key={i} className="gap-3 py-4">
                <CardHeader className="px-5">
                  <CardTitle className="text-base">{g.title || 'New section'}</CardTitle>
                  <CardAction><Mover what={g.title} i={i} n={drawer.length} onMove={(d) => setDrawer(moved(drawer, i, d))} onRemove={() => setDrawer(drawer.filter((_, j) => j !== i))} /></CardAction>
                </CardHeader>
                <CardContent className="grid gap-3 px-5">
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div className="grid gap-1"><Label className="text-xs">Section heading</Label><Input value={g.title} onChange={(e) => setDrawer(drawer.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} /></div>
                    <label className="flex items-center gap-2 pb-2 text-xs font-semibold"><Switch checked={!!g.compact} onCheckedChange={(v) => setDrawer(drawer.map((x, j) => (j === i ? { ...x, compact: v } : x)))} /> Compact (text links only)</label>
                  </div>
                  {g.items.map((it, k) => {
                    const setIt = (p: Partial<DrawerItem>) => setDrawer(drawer.map((x, j) => (j === i ? { ...x, items: x.items.map((y, m) => (m === k ? { ...y, ...p } : y)) } : x)));
                    return (
                      <div key={k} className="grid gap-2 rounded-lg bg-muted/50 p-2">
                        <div className="flex justify-end"><Mover what={it.label} i={k} n={g.items.length} onMove={(d) => setDrawer(drawer.map((x, j) => (j === i ? { ...x, items: moved(x.items, k, d) } : x)))} onRemove={() => setDrawer(drawer.map((x, j) => (j === i ? { ...x, items: x.items.filter((_, m) => m !== k) } : x)))} /></div>
                        <LinkRow label={it.label} href={it.href} external={it.external} onChange={setIt} />
                        {!g.compact && (
                          <div className="grid gap-2 sm:grid-cols-[1.6fr_1fr]">
                            <div className="grid gap-1"><Label className="text-xs">Line under it</Label><Input value={it.note ?? ''} onChange={(e) => setIt({ note: e.target.value })} /></div>
                            <div className="grid gap-1"><Label className="text-xs">Icon</Label>
                              <NativeSelect value={it.icon ?? ''} onChange={(e) => setIt({ icon: e.target.value || undefined })}>
                                <NativeSelectOption value="">None</NativeSelectOption>
                                {icons.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
                              </NativeSelect>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div><Button type="button" size="sm" variant="outline" onClick={() => setDrawer(drawer.map((x, j) => (j === i ? { ...x, items: [...x.items, { label: '', href: '' }] } : x)))}><Plus /> Add a link</Button></div>
                </CardContent>
              </Card>
            ))}
            <div><Button type="button" variant="outline" onClick={() => setDrawer([...drawer, { title: '', items: [] }])}><Plus /> Add a section</Button></div>
          </>
        )}

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur">
          <span className={cn('text-sm', dirty ? 'font-semibold' : 'text-muted-foreground')}>{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {(saved.nav || saved.drawer || saved.menu_options) && <Button type="button" variant="ghost" size="sm" onClick={reset}><RotateCcw /> Built-in menus</Button>}
            <Button type="button" variant="outline" size="sm" disabled={!dirty} onClick={() => { setNav(base.nav); setDrawer(base.drawer); setOpts(base.opts); }}>Undo changes</Button>
            <Button type="button" size="sm" disabled={!dirty || saving} onClick={save}>{saving && <Loader2 className="animate-spin" />} Save</Button>
          </div>
        </div>
      </div>
      <Toaster position="top-center" richColors />
    </>
  );
}
