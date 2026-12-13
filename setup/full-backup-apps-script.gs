/**
 * Dayspring — weekly full backup to Google Drive (2026-12-13).
 *
 * The free Supabase plan keeps no backups you can restore, so this copies every church table
 * (money, attendance, follow-up, team, students, forms, testimonies, content…) into a dated file
 * in a Drive folder called "Dayspring website backups", every Sunday night. It keeps the last 26
 * (six months) and deletes older ones. Nothing is sent anywhere else.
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
  folder.createFile(Utilities.zip([blob], 'dayspring-backup ' + stamp + '.zip'));

  // Keep the newest KEEP backups.
  var files = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/^dayspring-backup /.test(f.getName())) files.push(f); }
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(KEEP).forEach(function (f) { f.setTrashed(true); });

  var total = 0; for (var k in data.counts) total += data.counts[k];
  Logger.log('Backup saved: ' + total + ' rows in ' + Object.keys(data.counts).length + ' tables.' + (data.problems.length ? ' Could not read: ' + data.problems.join(', ') : ''));
}
