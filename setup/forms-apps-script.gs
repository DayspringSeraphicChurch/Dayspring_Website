/**
 * Dayspring — prayer requests & salvation responses → Google Sheet + church email. Free.
 *
 * Setup (5 minutes, signed in as dayspringingseraphs@gmail.com):
 *  1. Create a Google Sheet called "Dayspring Website Responses".
 *  2. Extensions → Apps Script. Delete the sample code and paste this whole file. Save.
 *  3. Deploy → New deployment → type "Web app".
 *       Execute as: Me    ·    Who has access: Anyone
 *     Click Deploy, allow the permissions, and copy the Web app URL (ends in /exec).
 *  4. Give that URL to the website as PUBLIC_FORMS_URL (Vercel → Settings → Environment Variables).
 *
 * Updating this script later: paste the new version, Save, then Deploy → Manage deployments →
 * ✏️ (edit) → Version: "New version" → Deploy. The URL stays the same, so the website needs no change.
 */
const NOTIFY = 'dayspringingseraphs@gmail.com';

const SHEETS = {
  prayer:    { name: 'Prayer Requests',      cols: ['Received', 'Name', 'Phone / WhatsApp', 'Email', 'Request', 'Share with prayer team?', 'Page'] },
  salvation: { name: 'Salvation Responses',  cols: ['Received', 'Name', 'Phone / WhatsApp', 'Email', 'Location', 'Response', 'Page'] },
  visit:     { name: 'Planned Visits',       cols: ['Received', 'Name', 'Phone / WhatsApp', 'Email', 'Sunday', 'Location', 'Adults', 'Children', 'Heard about us', 'Meet at entrance?', 'Message', 'Page'] },
  testimony: { name: 'Testimonies',          cols: ['Received', 'Category', 'Name', 'Phone / WhatsApp', 'Email', 'Sex', 'Country', 'Testimony', 'Who can see it', 'Show name as', 'Page'] },
  class:     { name: 'Class Registrations',  cols: ['Received', 'Name', 'Phone / WhatsApp', 'Email', 'Class', 'Message', 'Page'] },
  book:      { name: 'Book Orders',          cols: ['Received', 'Name', 'Phone / WhatsApp', 'Email', 'Copies', 'Delivery', 'Address', 'Message', 'Page'] },
};

function doPost(e) {
  const p = e.parameter || {};
  if (p.website) return ok_(); // honeypot field: bots fill it, people don't see it
  const kind = SHEETS[p.kind] ? p.kind : 'prayer';
  const conf = SHEETS[kind];
  const sheet = sheet_(conf);
  const clip = (v, n) => String(v || '').slice(0, n || 200);
  const now = new Date();

  const row =
    kind === 'prayer' ? [now, clip(p.name), clip(p.phone, 40), clip(p.email, 120), clip(p.request, 2000), p.share === 'yes' ? 'Yes' : 'No', clip(p.page)]
    : kind === 'salvation' ? [now, clip(p.name), clip(p.phone, 40), clip(p.email, 120), clip(p.location), clip(p.response, 120), clip(p.page)]
    : kind === 'testimony' ? [now, clip(p.category, 60), clip(p.name), clip(p.phone, 40), clip(p.email, 120), clip(p.sex, 10), clip(p.country, 60), clip(p.body, 4000), p.visibility === 'public' ? 'Public (after review)' : 'Private', clip(p.display_name || '-', 20), clip(p.page)]
    : kind === 'visit' ? [now, clip(p.name), clip(p.phone, 40), clip(p.email, 120), clip(p.date, 40), clip(p.branch, 60), clip(p.adults, 3), clip(p.children, 3), clip(p.heard, 60), p.meet === 'yes' ? 'Yes' : 'No', clip(p.message, 1000), clip(p.page)]
    : kind === 'book' ? [now, clip(p.name), clip(p.phone, 40), clip(p.email, 120), clip(p.copies, 4), clip(p.delivery, 40), clip(p.address, 300), clip(p.message, 600), clip(p.page)]
    : [now, clip(p.name), clip(p.phone, 40), clip(p.email, 120), clip(p.course, 80), clip(p.message, 1000), clip(p.page)];
  sheet.appendRow(row);

  // Titles: what it is first, then who — easy to scan in the inbox.
  const who = clip(p.name, 80) || (kind === 'testimony' ? 'a member' : 'a visitor');
  const subject = String(
    kind === 'prayer' ? `🙏 Prayer request: ${who}`
    : kind === 'salvation' ? `🎉 Salvation response: ${who} — ${clip(p.response, 80)}`
    : kind === 'testimony' ? `🙌 Testimony: ${who} — ${clip(p.category, 60) || 'General'} (${p.visibility === 'public' ? 'may be shared' : 'private'})`
    : kind === 'visit' ? `👋 Planned visit: ${who} — ${clip(p.date, 40)}`
    : kind === 'book' ? `📕 Book order: ${clip(p.copies, 4) || 1} × Power For Exploit — ${who}`
    : `📝 Class registration: ${clip(p.course, 80)} — ${who}`
  );
  const fmt = (v) => (v instanceof Date ? Utilities.formatDate(v, 'Africa/Lagos', 'EEE d MMM yyyy, h:mm a') : String(v === undefined || v === null ? '' : v));
  const esc = (t) => fmt(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
  const lines = conf.cols.map((c, i) => `${c}: ${fmt(row[i])}`);
  const next = {
    prayer: 'Pray, and if they asked, add them to the prayer team list.',
    salvation: 'Call or WhatsApp them within 24 hours and invite them to the Foundational Class.',
    testimony: 'Read it in Admin → Testimonies. Approve it there if it can be shared.',
    visit: 'Let the welcome team know so someone meets them at the entrance.',
    book: 'Confirm the order and delivery with them on WhatsApp.',
    class: 'Approve the student in Admin → E-learning.',
  }[kind];
  const phone = clip(p.phone, 40).replace(/[^\d+]/g, '');
  const wa = phone ? 'https://wa.me/' + phone.replace(/^0/, '234').replace(/\D/g, '') : '';
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#141218">
    <div style="background:#2b2842;color:#fff;padding:14px 18px;border-radius:10px 10px 0 0;font-size:16px"><b>${esc(subject)}</b></div>
    <table style="width:100%;border-collapse:collapse;border:1px solid #eee;border-top:0;font-size:14px">
      ${conf.cols.map((c, i) => `<tr><td style="padding:8px 12px;color:#6b6878;width:38%;border-top:1px solid #eee;vertical-align:top">${esc(c)}</td><td style="padding:8px 12px;border-top:1px solid #eee">${esc(row[i]) || '—'}</td></tr>`).join('')}
    </table>
    <p style="font-size:14px;margin:14px 0">${wa ? `<a href="${wa}" style="background:#25d366;color:#fff;padding:8px 14px;border-radius:999px;text-decoration:none;margin-right:6px">WhatsApp ${esc(clip(p.name, 40).split(' ')[0] || 'them')}</a>` : ''}<a href="${SpreadsheetApp.getActive().getUrl()}" style="color:#423e61">All responses</a></p>
    <p style="font-size:13px;color:#6b6878;margin:0">Next step: ${next}</p>
  </div>`;
  const mail = { to: NOTIFY, subject, body: lines.join('\n') + `\n\nNext step: ${next}\n\nAll responses: ${SpreadsheetApp.getActive().getUrl()}`, htmlBody: html, name: 'Dayspring Website' };
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email || '')) mail.replyTo = p.email;
  MailApp.sendEmail(mail);
  return ok_();
}

function doGet() { return ok_(); }

function sheet_(conf) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(conf.name);
  if (!sh) {
    sh = ss.insertSheet(conf.name);
    sh.appendRow(conf.cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, conf.cols.length).setFontWeight('bold');
  }
  return sh;
}

function ok_() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
