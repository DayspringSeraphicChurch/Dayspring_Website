// Small helpers for the Treasury / Attendance / Follow-up dashboards: dates, periods, money, charts, CSV.
import { Chart, BarController, BarElement, LineController, LineElement, PointElement, DoughnutController, ArcElement, CategoryScale, LinearScale, Tooltip, Legend, Filler } from 'chart.js';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, DoughnutController, ArcElement, CategoryScale, LinearScale, Tooltip, Legend, Filler);
Chart.defaults.font.family = 'inherit';
// Axis and legend text follow the light/dark theme.
const themeColors = () => {
  const cs = getComputedStyle(document.documentElement);
  Chart.defaults.color = cs.getPropertyValue('--muted').trim() || '#6b6474';
  Chart.defaults.borderColor = cs.getPropertyValue('--line-dark').trim() || 'rgba(0,0,0,0.1)';
};
if (typeof document !== 'undefined') {
  themeColors();
  new MutationObserver(() => { themeColors(); Object.values(Chart.instances).forEach((c) => c.update('none')); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
Chart.defaults.plugins.legend.labels.boxWidth = 12;

export const PALETTE = ['#5b2a86', '#ff6600', '#f5b700', '#1f9d8b', '#d6457a', '#3b82c4', '#8a8a8a', '#7a3d00', '#2e7d32'];
export const BRANCH_COLOR: Record<string, string> = { laibuga: '#5b2a86', 'oke-aro': '#ff6600' };

/** Today in Lagos as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const d = (s: string) => new Date(s + 'T12:00:00Z');
export const iso = (x: Date) => x.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => { const x = d(s); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
/** Monday of the week containing `s`. */
export const weekOf = (s: string) => { const x = d(s); const dow = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - dow); return iso(x); };
export const monthOf = (s: string) => s.slice(0, 7);
export const monthStart = (s: string) => s.slice(0, 8) + '01';
export const addMonths = (s: string, n: number) => { const x = d(monthStart(s)); x.setUTCMonth(x.getUTCMonth() + n); return iso(x); };
export const monthEnd = (s: string) => addDays(addMonths(s, 1), -1);
export const dayLabel = (s: string) => d(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDay = (s: string) => d(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const monthLabel = (m: string) => d(m + '-15').toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
export const longMonth = (m: string) => d(m + '-15').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export type Period = { id: string; label: string; from: string; to: string; prevFrom: string; prevTo: string; prevLabel: string };
/** Named periods, each with the matching earlier period to compare against. */
export function period(id: string, customFrom?: string, customTo?: string): Period {
  const t = today();
  const span = (from: string, to: string) => Math.round((d(to).getTime() - d(from).getTime()) / 864e5) + 1;
  switch (id) {
    case 'week': { const f = weekOf(t); return { id, label: 'This week', from: f, to: addDays(f, 6), prevFrom: addDays(f, -7), prevTo: addDays(f, -1), prevLabel: 'last week' }; }
    case 'lastweek': { const f = addDays(weekOf(t), -7); return { id, label: 'Last week', from: f, to: addDays(f, 6), prevFrom: addDays(f, -7), prevTo: addDays(f, -1), prevLabel: 'the week before' }; }
    case 'month': { const f = monthStart(t); return { id, label: 'This month', from: f, to: monthEnd(f), prevFrom: addMonths(f, -1), prevTo: monthEnd(addMonths(f, -1)), prevLabel: 'last month' }; }
    case 'lastmonth': { const f = addMonths(t, -1); return { id, label: 'Last month', from: f, to: monthEnd(f), prevFrom: addMonths(f, -1), prevTo: monthEnd(addMonths(f, -1)), prevLabel: 'the month before' }; }
    case 'quarter': { const m = Number(t.slice(5, 7)); const f = `${t.slice(0, 4)}-${String(m - ((m - 1) % 3)).padStart(2, '0')}-01`; return { id, label: 'This quarter', from: f, to: monthEnd(addMonths(f, 2)), prevFrom: addMonths(f, -3), prevTo: addDays(f, -1), prevLabel: 'last quarter' }; }
    case 'year': { const y = Number(t.slice(0, 4)); return { id, label: 'This year', from: `${y}-01-01`, to: `${y}-12-31`, prevFrom: `${y - 1}-01-01`, prevTo: `${y - 1}-12-31`, prevLabel: 'last year' }; }
    case 'lastyear': { const y = Number(t.slice(0, 4)) - 1; return { id, label: 'Last year', from: `${y}-01-01`, to: `${y}-12-31`, prevFrom: `${y - 1}-01-01`, prevTo: `${y - 1}-12-31`, prevLabel: `${y - 1}` }; }
    default: {
      const from = customFrom || addDays(t, -29), to = customTo || t, n = span(from, to);
      return { id: 'custom', label: `${shortDay(from)} – ${shortDay(to)}`, from, to, prevFrom: addDays(from, -n), prevTo: addDays(from, -1), prevLabel: 'the period before' };
    }
  }
}
export const periodOptions = [
  ['week', 'This week'], ['lastweek', 'Last week'], ['month', 'This month'], ['lastmonth', 'Last month'],
  ['quarter', 'This quarter'], ['year', 'This year'], ['lastyear', 'Last year'], ['custom', 'Pick dates…'],
] as const;

export const naira = (n: number, short = false) => {
  if (short && Math.abs(n) >= 1e6) return '₦' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.0+$/, '') + 'm';
  if (short && Math.abs(n) >= 1e3) return '₦' + Math.round(n / 1e3) + 'k';
  return '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 2 });
};
export const num = (n: number) => Math.round(n).toLocaleString('en-NG');
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);

/** "▲ 12% vs last month" */
export function change(now: number, before: number, label: string) {
  if (!before) return { text: now ? `New — nothing ${label}` : `Same as ${label}`, cls: '' };
  const p = ((now - before) / before) * 100;
  if (Math.abs(p) < 0.5) return { text: `Same as ${label}`, cls: '' };
  return { text: `${p > 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0)}% vs ${label}`, cls: p > 0 ? 'up' : 'down' };
}

/** Last n week-starts (Mondays), oldest first, ending with the week of `end`. */
export const lastWeeks = (n: number, end = today()) => Array.from({ length: n }, (_, i) => addDays(weekOf(end), -7 * (n - 1 - i)));
/** Last n months (YYYY-MM), oldest first. */
export const lastMonths = (n: number, end = today()) => Array.from({ length: n }, (_, i) => monthOf(addMonths(end, -(n - 1 - i))));

const charts = new Map<string, Chart>();
/** Draw (or redraw) a chart into the canvas with this id. */
export function draw(id: string, config: any) {
  charts.get(id)?.destroy();
  const el = document.getElementById(id) as HTMLCanvasElement | null;
  if (!el) return;
  config.options = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, ...(config.options ?? {}) };
  charts.set(id, new Chart(el, config));
}

/** Download rows as a CSV file (opens in Excel / Google Sheets). */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
