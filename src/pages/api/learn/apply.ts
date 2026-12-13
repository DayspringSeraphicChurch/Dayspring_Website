// Apply for a class from the student portal — no account needed. The application lands in
// Admin → E-learning → Applications, where the coordinator taps "Approve & create login": that
// makes their login and gives a WhatsApp message with their email, password and admission number.
import type { APIRoute } from 'astro';
import { db, json } from '../../../lib/server';
import { alertTeam, waLink } from '../../../lib/alerts';
import { siteUrl } from '../../../lib/notify';
import { courses } from '../../../data/learn';

export const prerender = false;

const recent = new Map<string, number[]>();

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  let b: Record<string, string>;
  try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  if (b.website) return json({ ok: true }); // bot trap
  const ip = clientAddress || '?';
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (hits.length >= 5) return json({ error: 'Too many applications from here. Please try again in a few minutes.' }, 429);
  recent.set(ip, [...hits, now]);

  const s = (k: string, n = 120) => String(b[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const course = courses.find((c) => c.slug === b.course);
  const full_name = s('full_name', 80), phone = s('phone', 40), email = s('email', 200).toLowerCase(), gender = s('gender', 20), area = s('area', 80), note = String(b.message ?? '').trim().slice(0, 1500);
  if (!course) return json({ error: 'Choose a class.' }, 400);
  if (full_name.length < 3) return json({ error: 'Enter your full name.' }, 400);
  if (phone.replace(/\D/g, '').length < 10) return json({ error: 'Enter a phone number we can reach you on (WhatsApp if you have it).' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email — you’ll sign in with it.' }, 400);

  const sb = db();
  if (!sb) return json({ error: 'Applications aren’t available right now. Please contact the church office.' }, 500);

  // Same person, same class, still waiting: don't make a second application.
  const { data: dup } = await sb.from('lms_applications').select('id,status').eq('course', course.slug).eq('email', email).order('applied_at', { ascending: false }).limit(1);
  if (dup?.[0] && ['pending', 'review', 'waitlisted'].includes(dup[0].status)) return json({ ok: true, already: true });
  if (dup?.[0]?.status === 'approved') return json({ ok: true, approved: true });

  const { error } = await sb.from('lms_applications').insert({
    external_id: `portal:${course.slug}:${email}:${now}`,
    course: course.slug, full_name, phone, email, gender, area,
    answers: note ? { 'Why do you want to join?': note } : {},
    source: 'portal',
  });
  if (error) return json({ error: 'We couldn’t save your application. Please try again.' }, 500);

  const wa = waLink(phone);
  await alertTeam('class', `📝 New application: ${course.title}\n\nName: ${full_name}\nPhone: ${phone}\nEmail: ${email}${area ? `\nArea: ${area}` : ''}${note ? `\n\n“${note.slice(0, 400)}”` : ''}\n\n➡️ Approve it in Admin → E-learning → Applications (that creates their login).\n${siteUrl(url.origin)}/Jay-of-clay-09/learning/`, wa ? { text: `💬 WhatsApp ${full_name.split(' ')[0]}`, url: wa } : undefined);
  return json({ ok: true });
};
