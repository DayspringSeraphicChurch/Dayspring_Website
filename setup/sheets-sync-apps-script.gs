/**
 * Dayspring website ⇄ Google Sheet
 * ─────────────────────────────────
 * Paste this whole file into BOTH spreadsheets (Extensions → Apps Script):
 *   • "Discipleship - Church First-Timer Follow-Up Database"
 *   • "2026 Foundational Class Applications"
 * It works out which one it is from the spreadsheet's name.
 *
 * What it does
 *   • Every new Google Form answer is sent to the website straight away.
 *   • "Send everything now" copies all existing rows to the website once (safe to repeat — no duplicates).
 *   • Every night it fills a "From website" tab with the latest statuses, calls and approvals,
 *     so the sheet stays a full copy. (The website is the main record — make changes there.)
 *
 * After pasting: Save, reload the spreadsheet, then use the new menu "Dayspring website" → "Connect".
 */

var SITE = 'https://dayspring-website-chi.vercel.app';
var SKIP_TABS = /dashboard|follow-?up$|from website|summary/i;   // tabs that are formulas / reports, not people

function kind_() {
  return /foundational/i.test(SpreadsheetApp.getActive().getName()) ? 'foundational' : 'firsttimers';
}
function site_() { return PropertiesService.getScriptProperties().getProperty('SITE') || SITE; }
function secret_() { return PropertiesService.getScriptProperties().getProperty('SECRET') || ''; }

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Dayspring website')
    .addItem('1. Connect (once)', 'connect')
    .addItem('2. Send everything now', 'sendAll')
    .addItem('3. Update "From website" tab now', 'pullFromWebsite')
    .addSeparator()
    .addItem('Check connection', 'checkConnection')
    .addToUi();
}

/** Asks for the secret, then switches on the automatic sending and the nightly copy. */
function connect() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Connect to the website', 'Paste the SHEETS_SYNC_SECRET (the same one added in Vercel):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var secret = r.getResponseText().trim();
  if (secret.length < 16) { ui.alert('That secret looks too short.'); return; }
  PropertiesService.getScriptProperties().setProperty('SECRET', secret);

  var ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onFormAnswer').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('pullFromWebsite').timeBased().everyDays(1).atHour(1).inTimezone('Africa/Lagos').create();

  var test = call_('POST', '/api/sync/intake', { sheet: kind_(), tab: 'test', rows: [] });
  ui.alert(test.ok ? 'Connected ✓\n\nNew form answers now go to the website automatically.\n\nNext: "Send everything now" to copy the existing rows.' : 'Could not connect: ' + (test.error || 'unknown error'));
}

/** Runs by itself on every new Google Form answer. */
function onFormAnswer(e) {
  // Read the row exactly as saved in the sheet (real dates, not text that could be read the wrong way round).
  var sh = e.range.getSheet();
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var vals = sh.getRange(e.range.getRow(), 1, 1, sh.getLastColumn()).getValues()[0];
  var row = {};
  for (var c = 0; c < headers.length; c++) {
    var v = vals[c];
    if (v === '' || v === null) continue;
    row[String(headers[c]).trim() || ('Column ' + (c + 1))] = v instanceof Date ? iso_(v) : String(v);
  }
  var res = call_('POST', '/api/sync/intake', { sheet: kind_(), tab: sh.getName(), rows: [row] });
  if (!res.ok) console.error('Website did not accept the answer: ' + (res.error || ''));
}

/** Sends every row from every people tab. Safe to run again — the website ignores people it already has. */
function sendAll() {
  var ss = SpreadsheetApp.getActive();
  var report = [];
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (SKIP_TABS.test(name)) return;
    var values = sh.getDataRange().getValues();
    if (values.length < 2) return;
    var headers = values[0].map(function (h) { return String(h).trim(); });
    var joined = headers.join(' ').toLowerCase();
    if (joined.indexOf('name') < 0) return;                     // not a list of people
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var obj = {}, any = false;
      for (var c = 0; c < headers.length; c++) {
        var v = values[i][c];
        if (v === '' || v === null) continue;
        obj[headers[c] || ('Column ' + (c + 1))] = v instanceof Date ? iso_(v) : String(v);
        any = true;
      }
      if (any) rows.push(obj);
    }
    var added = 0, linked = 0;
    for (var s = 0; s < rows.length; s += 150) {
      var res = call_('POST', '/api/sync/intake', { sheet: kind_(), tab: name, rows: rows.slice(s, s + 150) });
      if (!res.ok) { report.push(name + ': stopped — ' + (res.error || 'error')); return; }
      added += res.added || 0; linked += res.linked || 0;
    }
    report.push(name + ': ' + rows.length + ' rows → ' + added + ' new on the website' + (linked ? ', ' + linked + ' matched to people already there' : ''));
  });
  SpreadsheetApp.getUi().alert('Sent to the website\n\n' + (report.join('\n') || 'No people tabs found.'));
  pullFromWebsite();
}

/** Writes the website's latest view into the "From website" tab. Runs every night by itself. */
function pullFromWebsite() {
  var res = call_('GET', '/api/sync/export?sheet=' + kind_() + '&secret=' + encodeURIComponent(secret_()));
  if (!res.headers) { console.error(res.error || 'No data'); return; }
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName('From website') || ss.insertSheet('From website');
  sh.clear();
  var data = [res.headers].concat(res.rows);
  sh.getRange(1, 1, data.length, res.headers.length).setValues(data);
  sh.getRange(1, 1, 1, res.headers.length).setFontWeight('bold').setBackground('#5b2a86').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange(1, 1).setNote('Copied from the website on ' + new Date().toLocaleString() + '.\nMake changes on the website (Admin → Follow-up / E-learning); this tab is replaced every night.');
  try { sh.autoResizeColumns(1, res.headers.length); } catch (e) {}
}

function checkConnection() {
  var res = call_('POST', '/api/sync/intake', { sheet: kind_(), tab: 'test', rows: [] });
  SpreadsheetApp.getUi().alert(res.ok ? 'Connected ✓ (' + kind_() + ')' : 'Not connected: ' + (res.error || 'unknown error'));
}

function call_(method, path, body) {
  var opts = { method: method, muteHttpExceptions: true, contentType: 'application/json' };
  if (body) { body.secret = secret_(); opts.payload = JSON.stringify(body); }
  try {
    var r = UrlFetchApp.fetch(site_() + path, opts);
    return JSON.parse(r.getContentText() || '{}');
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
function iso_(d) { return Utilities.formatDate(d, 'Africa/Lagos', "yyyy-MM-dd'T'HH:mm:ss"); }
