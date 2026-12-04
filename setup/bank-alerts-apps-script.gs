/**
 * Dayspring — bank alert e-mails → website
 * ─────────────────────────────────────────
 * Runs inside the CHURCH Gmail (the address that receives Providus / Globus alerts).
 * Every 15 minutes it sends new credit/debit alerts to the website, where they wait in
 * Finance → Bank & cash to be matched. Each e-mail is labelled "Dayspring/Sent to website".
 *
 * Setup (once):
 * 1. Signed in as the church Gmail, go to script.google.com → New project → paste this → Save.
 * 2. Run the function "connect" (▶ Run) and allow access when Google asks
 *    ("Advanced → Go to … (unsafe)" is normal for your own script). Paste the SHEETS_SYNC_SECRET when asked.
 *    (If no box appears, open Project Settings → Script properties and add SECRET = the secret.)
 */
var SITE = 'https://dayspring-website-chi.vercel.app';
// Which e-mails to look at. Widen this if your bank alerts come from another address.
var QUERY = '(from:providus OR from:globus OR from:providusbank OR from:globusbank OR subject:(credit alert) OR subject:(debit alert) OR subject:(transaction alert)) newer_than:3d -label:dayspring-sent-to-website';
var LABEL = 'Dayspring/Sent to website';

function connect() {
  var secret = '';
  try { secret = Browser.inputBox('Paste the SHEETS_SYNC_SECRET (the same one in Vercel):'); } catch (e) {}
  if (secret && secret !== 'cancel') PropertiesService.getScriptProperties().setProperty('SECRET', secret.trim());
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('checkAlerts').timeBased().everyMinutes(15).create();
  checkAlerts();
}

function checkAlerts() {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET') || '';
  if (!secret) { console.error('No SECRET set — run connect() first.'); return; }
  var label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  var threads = GmailApp.search(QUERY, 0, 50);
  threads.forEach(function (th) {
    var allDone = true;
    th.getMessages().forEach(function (m) {
      var id = m.getId();
      if (PropertiesService.getScriptProperties().getProperty('done_' + id)) return;
      var res;
      try {
        res = JSON.parse(UrlFetchApp.fetch(SITE + '/api/sync/alert', {
          method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          payload: JSON.stringify({ secret: secret, id: id, from: m.getFrom(), subject: m.getSubject(), date: m.getDate().toISOString(), text: m.getPlainBody() }),
        }).getContentText());
      } catch (e) { res = { error: String(e) }; }
      if (res && res.ok) PropertiesService.getScriptProperties().setProperty('done_' + id, '1');
      else { allDone = false; console.error('Not sent: ' + m.getSubject() + ' — ' + (res && res.error)); }
    });
    if (allDone) th.addLabel(label);
  });
}
