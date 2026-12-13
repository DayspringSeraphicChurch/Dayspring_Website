/**
 * Dayspring — weekly full backup to Google Drive (2026-12-13).
 *
 * The free Supabase plan keeps no backups you can restore, so this copies every church table
 * (money, attendance, follow-up, team, students, forms, testimonies, content…) into a dated file
 * in a Drive folder called "Dayspring website backups", every Sunday night. It keeps the last 26
 * (six months) and deletes older ones. Each week it also emails a copy, with a SHA-256 fingerprint,
 * to EMAIL_TO (an inbox outside the church account), so a wiped or edited Drive file can be spotted
 * and replaced. Files over 20 MB are not attached (Gmail limit); the email then carries the fingerprint only.
 *
 * Set up once (5 minutes), signed in to the church Google account:
 * 1. Go to script.google.com → New project. Name it "Dayspring backup".
 * 2. Delete what's there, paste this whole file, click Save.
 * 3. Project Settings (gear) → Script Properties → Add: SECRET = the SHEETS_SYNC_SECRET from Vercel. Save.
 * 4. Back in the editor, choose the function "setup" at the top and click Run. Allow the access it asks for
 *    ("Advanced → Go to Dayspring backup" is normal for your own script).
 *    It makes the first backup straight away and sets the weekly timer.
 * 5. Open Drive → "Dayspring website backups" to see the file. To make one any time: run "backupNow".
 */

var SITE = 'https://www.dayspringsc.org';
var FOLDER = 'Dayspring website backups';
var KEEP = 26;
var EMAIL_TO = 'emmanuel.adeoti.96@gmail.com'; // off-account copy
var MAX_ATTACH = 20 * 1024 * 1024;

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backupNow') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupNow').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(23).create();
  backupNow();
}

function backupNow() {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret) throw new Error('Add SECRET in Project Settings → Script Properties first.');
  var res = UrlFetchApp.fetch(SITE + '/api/sync/export?sheet=backup&secret=' + encodeURIComponent(secret), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('The website said ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  var text = res.getContentText();
  var data = JSON.parse(text);

  var folders = DriveApp.getFoldersByName(FOLDER);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(FOLDER);
  var stamp = Utilities.formatDate(new Date(), 'Africa/Lagos', 'yyyy-MM-dd HHmm');
  var blob = Utilities.newBlob(text, 'application/json', 'dayspring-backup ' + stamp + '.json');
  var zip = Utilities.zip([blob], 'dayspring-backup ' + stamp + '.zip');
  var file = folder.createFile(zip);
  var bytes = zip.getBytes();
  var hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');

  // Keep the newest KEEP backups.
  var files = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/^dayspring-backup /.test(f.getName())) files.push(f); }
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(KEEP).forEach(function (f) { f.setTrashed(true); });

  var total = 0; for (var k in data.counts) total += data.counts[k];
  var summary = 'Backup saved: ' + total + ' rows in ' + Object.keys(data.counts).length + ' tables.' + (data.problems.length ? ' Could not read: ' + data.problems.join(', ') : '');
  Logger.log(summary);

  // Off-account copy + fingerprint.
  var small = bytes.length <= MAX_ATTACH;
  var body = summary + '\n\nFile: ' + file.getName() + ' (' + Math.round(bytes.length / 1024) + ' KB)'
    + '\nSHA-256 fingerprint: ' + hash
    + '\n\nIf the Drive copy ever has a different fingerprint, it has been changed — use the one attached here.'
    + (small ? '' : '\n\nToo large to attach this week; only the fingerprint is included.')
    + '\n\nContains members\' personal and finance data — keep this email private.';
  var opts = { name: 'Dayspring backup' };
  if (small) opts.attachments = [zip];
  MailApp.sendEmail(EMAIL_TO, 'Dayspring backup ' + stamp + (data.problems.length ? ' ⚠ problems' : ''), body, opts);
}
