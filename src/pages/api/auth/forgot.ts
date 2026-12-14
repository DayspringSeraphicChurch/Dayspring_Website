// "Forgot password?" for team members. No email service is needed: the server makes a one-time
// reset link and sends it to the person's own Telegram (the ID saved in Team & access). The answer
// is the same whether or not the email is on the team, so it can't be used to find out who is.
import type { APIRoute } from 'astro';
import { db, json, telegram } from '../../../lib/server';
import { alertTeam } from '../../../lib/alerts';
import { siteUrl } from '../../../lib/notify';

export const prerender = false;

const SAME = 'If that email belongs to a team member with Telegram set up, a reset link is on its way to their Telegram from @Dayspring_Media_bot. It works once, for 1 hour. No message? Ask the church office.';
const recent = new Map<string, number[]>();
const tooMany = (key: string, max: number) => {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t) => now - t < 3_600_000);
  recent.set(key, [...hits, now]);
  return hits.length >= max;
};

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  const sb = db();
  if (!sb) return json({ error: 'Not set up.' }, 503);
  const ip = (request.headers.get('x-forwarded-for') ?? clientAddress ?? '').split(',')[0].trim() || '?';
  const b = await request.json().catch(() => ({}));
  const email = String(b.email ?? '').trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Type your email address first.' }, 400);
  if (tooMany('ip:' + ip, 10) || tooMany('em:' + email, 3)) return json({ ok: true, message: SAME });

  const { data: staff } = await sb.from('admin_staff').select('name, telegram_id, active').eq('email', email).maybeSingle();
  const chat = String(staff?.telegram_id ?? '').trim();
  if (!staff?.active || !chat) return json({ ok: true, message: SAME });

  const { data, error } = await sb.auth.admin.generateLink({ type: 'recovery', email });
  const token = data?.properties?.hashed_token;
  if (error || !token) return json({ ok: true, message: SAME });
  const link = `${siteUrl(url.origin)}/account/?reset=${encodeURIComponent(token)}`;

  await telegram('sendMessage', {
    chat_id: chat,
    text: `🔑 Password reset for ${email}\n\nTap the button to choose a new password. It works once, for 1 hour.\n\nDidn't ask for this? Ignore it — your password stays the same — and tell the church office.`,
    reply_markup: { inline_keyboard: [[{ text: 'Choose a new password', url: link }]] },
  }).catch(() => null);
  await alertTeam('security', `🔑 Password reset requested\n${staff.name ? staff.name + ' · ' : ''}${email}\nLink sent to their own Telegram.`);
  return json({ ok: true, message: SAME });
};
