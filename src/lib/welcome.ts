// Sends a team member a one-time "choose your password" link and the admin address — by Telegram
// (church bot) and email (church Gmail) — so nobody has to pass a password around. Server only.
import type { SupabaseClient } from '@supabase/supabase-js';
import { telegram } from './server';
import { sendMail } from './mailer';
import { callName } from './journeys';
import { ADMIN_HOME } from '../pages/api/admin/home';

export async function sendSignInLink(sb: SupabaseClient, site: string, p: { email: string; name: string; telegram_id?: string; what: string; reset?: boolean }) {
  const { data, error } = await sb.auth.admin.generateLink({ type: 'recovery', email: p.email });
  const token = data?.properties?.hashed_token;
  if (error || !token) return { telegram: false, email: false };
  const link = `${site}/account/?reset=${encodeURIComponent(token)}`;
  const admin = `${site}${ADMIN_HOME}`;
  const block = `${site}/account/not-me/?t=${encodeURIComponent(token)}`;
  const first = p.name?.trim() ? callName(p.name, '') : '';
  const head = p.reset ? 'Here is a link to choose a new password' : `You now have access to the Dayspring website admin (${p.what})`;
  const lines = [
    `Hello${first ? ' ' + first : ''},`, '',
    `${head}.`, '',
    `1. Choose your password (link works once): ${link}`,
    `2. Then sign in here and bookmark it: ${admin}`,
    `   Email: ${p.email}`, '',
    'Link expired? On the sign-in page, type your email and tap “Forgot password?”.',
    'Please keep the admin address private. God bless you.',
    ...(p.reset ? ['', `Didn’t ask for this? Block this link: ${block}`] : []),
  ];
  const chat = String(p.telegram_id ?? '').trim();
  const tg = chat
    ? !!(await telegram('sendMessage', { chat_id: chat, text: lines.join('\n'), link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: 'Choose my password', url: link }], [{ text: 'Open the admin', url: admin }], ...(p.reset ? [[{ text: '🛑 I didn’t ask for this', url: block }]] : [])] } }).catch(() => null))?.ok
    : false;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#141218;font-size:15px;line-height:1.5">
    <p>Hello${first ? ' ' + esc(first) : ''},</p><p>${esc(head)}.</p>
    <p><a href="${link}" style="background:#ff6a00;color:#1a1208;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Choose my password</a></p>
    <p>Then sign in at <a href="${admin}">${admin}</a> with <b>${esc(p.email)}</b>, and bookmark it.</p>
    <p style="color:#6b6878;font-size:13px">The button works once. Expired? On the sign-in page, type your email and tap “Forgot password?”. Please keep the admin address private.</p>${p.reset ? `<p style="font-size:13px">Didn’t ask for this? <a href="${block}">Block this reset link</a> — your password stays the same.</p>` : ''}</div>`;
  const em = await sendMail(p.email, p.reset ? 'Dayspring admin: choose a new password' : 'Your Dayspring admin access', html, lines.join('\n'));
  return { telegram: tg, email: em };
}

/** Someone who already had a Dayspring sign-in (e.g. a student) was given admin access: tell them, with
 *  no password link (their password is unchanged). Telegram if we have their ID, and email. */
export async function sendAccessNotice(site: string, p: { email: string; name: string; telegram_id?: string; what: string }) {
  const admin = `${site}${ADMIN_HOME}`;
  const first = p.name?.trim() ? callName(p.name, '') : '';
  const lines = [
    `Hello${first ? ' ' + first : ''},`, '',
    `You now have access to the Dayspring website admin (${p.what}).`, '',
    `Sign in here and bookmark it: ${admin}`,
    `Email: ${p.email}`,
    'Password: the one you already use for your Dayspring account.', '',
    'Forgot it? On the sign-in page, type your email and tap “Forgot password?”.',
    'Please keep the admin address private. God bless you.',
  ];
  const chat = String(p.telegram_id ?? '').trim();
  const tg = chat
    ? !!(await telegram('sendMessage', { chat_id: chat, text: lines.join('\n'), link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: 'Open the admin', url: admin }]] } }).catch(() => null))?.ok
    : false;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#141218;font-size:15px;line-height:1.5">
    <p>Hello${first ? ' ' + esc(first) : ''},</p><p>You now have access to the Dayspring website admin (${esc(p.what)}).</p>
    <p><a href="${admin}" style="background:#ff6a00;color:#1a1208;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Open the admin</a></p>
    <p>Sign in with <b>${esc(p.email)}</b> and the password you already use for your Dayspring account. Bookmark the page.</p>
    <p style="color:#6b6878;font-size:13px">Forgot your password? On the sign-in page, type your email and tap “Forgot password?”. Please keep the admin address private.</p></div>`;
  const em = await sendMail(p.email, 'Your Dayspring admin access', html, lines.join('\n'));
  return { telegram: tg, email: em };
}
