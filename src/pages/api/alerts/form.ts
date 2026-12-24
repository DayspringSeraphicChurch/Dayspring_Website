// Website forms → Telegram alert to the team members who chose that alert (Team & access).
// The forms still go to the Google Sheet and the church email as before; this only adds the ping.
import type { APIRoute } from 'astro';
import { json } from '../../../lib/server';
import { alertTeam, waLink } from '../../../lib/alerts';
import { siteUrl } from '../../../lib/notify';
import type { AlertKind } from '../../../data/admin';

export const prerender = false;

const KINDS: AlertKind[] = ['visit', 'salvation', 'prayer', 'testimony', 'class', 'book'];
// A light brake on abuse: at most 6 alerts per address in 10 minutes (per server instance).
const recent = new Map<string, number[]>();

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  let p: URLSearchParams;
  try { p = new URLSearchParams(await request.text()); } catch { return json({ ok: false }, 400); }
  const kind = p.get('kind') as AlertKind;
  if (!KINDS.includes(kind) || p.get('website')) return json({ ok: true }); // unknown kind or the bot trap
  const ip = clientAddress || request.headers.get('x-forwarded-for') || '?';
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (hits.length >= 6) return json({ ok: true, skipped: 'too many' });
  recent.set(ip, [...hits, now]);

  const g = (k: string, n = 200) => String(p.get(k) ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const name = g('name', 80) || (kind === 'testimony' ? 'A member' : 'Someone');
  const phone = g('phone', 40);
  const site = siteUrl(url.origin);
  const lines: string[] = [];
  let head = '', next = '', link = '';
  switch (kind) {
    case 'visit':
      head = `👋 Planned visit: ${name}`;
      lines.push(g('date', 40) && `When: ${g('date', 40)}`, g('branch', 60) && `Branch: ${g('branch', 60)}`, `Coming: ${g('adults', 3) || '1'} adult(s)${+g('children', 3) > 0 ? `, ${g('children', 3)} child(ren)` : ''}`, p.get('meet') === 'yes' ? 'Would like someone to meet them' : '', g('message', 400) && `Note: ${g('message', 400)}`);
      next = 'Let the welcome team know so someone meets them at the entrance.';
      break;
    case 'salvation':
      head = `🎉 Salvation response: ${name}`;
      lines.push(g('response', 120) && `Response: ${g('response', 120)}`, g('location', 80) && `From: ${g('location', 80)}`);
      next = 'Call or WhatsApp them within 24 hours and invite them to the Foundational Class.';
      link = `${site}/Jay-of-clay-09/followup/`;
      break;
    case 'prayer':
      head = `🙏 Prayer request: ${name}`;
      lines.push(g('request', 1200));
      next = p.get('share') === 'yes' ? 'They’re happy for it to be shared with the prayer team.' : 'Keep it private.';
      break;
    case 'testimony':
      head = `🙌 New testimony: ${name}${g('category', 60) ? ` — ${g('category', 60)}` : ''}${g('programme', 120) ? ` (${g('programme', 120)})` : ''}`;
      lines.push(g('body', 600) + (String(p.get('body') ?? '').length > 600 ? '…' : ''), p.get('visibility') === 'public' ? 'May be shared after review.' : 'Private.');
      next = 'Read it and approve it if it can be shared.';
      link = `${site}/Jay-of-clay-09/testimonies/`;
      break;
    case 'class':
      head = `📝 Class registration: ${g('course', 80) || 'a class'}`;
      lines.push(`Name: ${name}`, g('message', 300));
      next = 'Approve the student in Admin → E-learning.';
      link = `${site}/Jay-of-clay-09/learning/`;
      break;
    case 'book':
      head = `📕 Book order: ${g('copies', 4) || 1} × Power For Exploit`;
      lines.push(`Name: ${name}`, g('delivery', 40) && `Delivery: ${g('delivery', 40)}`, g('address', 300) && `Address: ${g('address', 300)}`, g('message', 300));
      next = 'Confirm the order and delivery with them on WhatsApp.';
      break;
  }
  if (phone) lines.push(`Phone: ${phone}`);
  const text = [head, '', ...lines.filter(Boolean), '', `➡️ ${next}`, link && `\n${link}`].filter((x) => x !== false && x !== undefined).join('\n').replace(/\n{3,}/g, '\n\n');
  const wa = waLink(phone);
  const sent = await alertTeam(kind, text, wa ? { text: `💬 WhatsApp ${name.split(' ')[0]}`, url: wa } : undefined);
  return json({ ok: true, sent });
};
