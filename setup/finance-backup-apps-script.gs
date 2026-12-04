/**
 * Dayspring Finance — daily backup into this Google Sheet
 * ───────────────────────────────────────────────────────
 * 1. Make a new Google Sheet called "Dayspring Finance Backup".
 * 2. Extensions → Apps Script → paste this whole file → Save.
 * 3. Reload the sheet → menu "Finance backup" → "1. Connect" → paste the SHEETS_SYNC_SECRET.
 * Every night at 2 AM it copies every finance record into tabs here (Balances, Money in & out,
 * Service income, Requests, Receipts, Budgets, Pledges, Payroll, Bank checks, Branch reports,
 * Attendance) and adds one line to "Daily log" with each account's balance that day.
 * Google also keeps every older version (File → Version history).
 */
var SITE = 'https://dayspring-website-chi.vercel.app';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Finance backup')
    .addItem('1. Connect (once)', 'connect')
    .addItem('2. Back up now', 'backup')
    .addToUi();
}

function connect() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Connect to the website', 'Paste the SHEETS_SYNC_SECRET (the same one in Vercel):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty('SECRET', r.getResponseText().trim());
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backup').timeBased().everyDays(1).atHour(2).inTimezone('Africa/Lagos').create();
  var ok = backup();
  ui.alert(ok ? 'Connected ✓ — backed up now, and every night at 2 AM.' : 'Could not back up. Check the secret, and that the finance setup has been run.');
}

function backup() {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET') || '';
  var res;
  try {
    res = JSON.parse(UrlFetchApp.fetch(SITE + '/api/sync/export?sheet=finance&secret=' + encodeURIComponent(secret), { muteHttpExceptions: true }).getContentText());
  } catch (e) { console.error(e); return false; }
  if (!res.tabs) { console.error(res.error || 'No data'); return false; }
  var ss = SpreadsheetApp.getActive();
  res.tabs.forEach(function (t) {
    var sh = ss.getSheetByName(t.name) || ss.insertSheet(t.name);
    sh.clear();
    var data = [t.headers].concat(t.rows);
    sh.getRange(1, 1, data.length, t.headers.length).setValues(data);
    sh.getRange(1, 1, 1, t.headers.length).setFontWeight('bold').setBackground('#5b2a86').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    try { sh.autoResizeColumns(1, t.headers.length); } catch (e) {}
  });
  // One line per day with every account's balance.
  var log = ss.getSheetByName('Daily log') || ss.insertSheet('Daily log', 0);
  var names = res.totals.map(function (a) { return a.name; });
  var head = ['Date', 'Total'].concat(names);
  if (log.getLastRow() === 0) log.appendRow(head);
  else log.getRange(1, 1, 1, head.length).setValues([head]);
  log.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#ff6600').setFontColor('#ffffff');
  log.setFrozenRows(1);
  var total = res.totals.reduce(function (s, a) { return s + a.balance; }, 0);
  log.appendRow([Utilities.formatDate(new Date(), 'Africa/Lagos', 'yyyy-MM-dd HH:mm'), total].concat(res.totals.map(function (a) { return a.balance; })));
  ss.getSheets()[0].getRange(1, 1).setNote('Last backup: ' + new Date().toLocaleString());
  return true;
}
