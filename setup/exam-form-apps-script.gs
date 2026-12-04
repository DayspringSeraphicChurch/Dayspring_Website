/**
 * Dayspring — send a Google Form exam to the website.
 *
 * Put this in the Pastor's exam Form (not the spreadsheet):
 *   Form → ⋮ (three dots, top right) → Script editor → paste this → Save.
 *   Project Settings (⚙) → Script Properties → add:
 *       SECRET   = the same SHEETS_SYNC_SECRET as the other scripts
 *       COURSE   = foundational-class   or   discipleship-class   or   school-of-ministry
 *   Then choose the function "sendToWebsite" at the top and press ▶ Run (allow access the first time).
 *
 * It copies every question — with the right answers and points if the Form is a Quiz
 * (Settings → Make this a quiz, then "Answer key" on each question) — into the website as a DRAFT.
 * The examiner checks it under Admin → Exams before students can see it.
 * Run it again after editing the Form and it arrives as a new draft (delete the old one there).
 */
const SITE = 'https://dayspring-website-chi.vercel.app';

function sendToWebsite() {
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('SECRET');
  const course = props.getProperty('COURSE');
  if (!secret || !course) throw new Error('Add SECRET and COURSE under Project Settings → Script Properties first.');

  const form = FormApp.getActiveForm();
  const items = form.getItems().map(function (it) {
    const type = String(it.getType());
    const out = { type: type, title: it.getTitle(), help: it.getHelpText(), points: 0, choices: [] };
    var q = null;
    if (type === 'MULTIPLE_CHOICE') q = it.asMultipleChoiceItem();
    else if (type === 'CHECKBOX') q = it.asCheckboxItem();
    else if (type === 'LIST') q = it.asListItem();
    if (q) {
      out.points = q.getPoints();
      out.choices = q.getChoices().map(function (c) { return { value: c.getValue(), correct: c.isCorrectAnswer() }; });
    } else if (type === 'TEXT') out.points = it.asTextItem().getPoints();
    else if (type === 'PARAGRAPH_TEXT') out.points = it.asParagraphTextItem().getPoints();
    return out;
  });

  const res = UrlFetchApp.fetch(SITE + '/api/exams/form', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ secret: secret, course: course, title: form.getTitle(), description: form.getDescription(), formUrl: form.getEditUrl(), items: items }),
  });
  const body = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() !== 200) throw new Error('Website said: ' + (body.error || res.getResponseCode()));
  Logger.log('Sent ' + body.questions + ' questions to the website as a draft exam.' +
    (body.missingKeys ? ' ' + body.missingKeys + ' objective question(s) have no answer key yet — set them on the website before publishing.' : ''));
}
