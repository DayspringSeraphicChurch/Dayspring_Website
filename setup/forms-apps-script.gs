/**
 * Dayspring — prayer requests & salvation responses → Google Sheet + church email. Free.
 *
 * Setup (5 minutes, signed in as dayspringingseraphs@gmail.com):
 *  1. Create a Google Sheet called "Dayspring Live Responses".
 *  2. Extensions → Apps Script. Delete the sample code and paste this whole file. Save.
 *  3. Deploy → New deployment → type "Web app".
 *       Execute as: Me    ·    Who has access: Anyone
 *     Click Deploy, allow the permissions, and copy the Web app URL (ends in /exec).
 *  4. Give that URL to the website as PUBLIC_FORMS_URL (Vercel → Settings → Environment Variables).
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

  const subject =
    kind === 'prayer' ? `Prayer request from ${clip(p.name) || 'a visitor'}`
    : kind === 'salvation' ? `🎉 Salvation response: ${clip(p.name) || 'a visitor'} (${clip(p.response, 120)})`
    : kind === 'testimony' ? `🙌 Testimony (${p.visibility === 'public' ? 'public' : 'private'}): ${clip(p.category, 60)} — ${clip(p.name) || 'a member'}`
    : kind === 'visit' ? `👋 Planned visit: ${clip(p.name) || 'a visitor'} — ${clip(p.date, 40)}`
    : kind === 'book' ? `📕 Book order: ${clip(p.copies, 4) || 1} × Power For Exploit — ${clip(p.name) || 'a reader'}`
    : `New registration: ${clip(p.course, 80)} — ${clip(p.name) || 'a visitor'}`;
  const lines = conf.cols.map((c, i) => `${c}: ${row[i] instanceof Date ? row[i].toLocaleString('en-GB', { timeZone: 'Africa/Lagos' }) : row[i]}`);
  const mail = { to: NOTIFY, subject, body: lines.join('\n') + `\n\nAll responses: ${SpreadsheetApp.getActive().getUrl()}` };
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
