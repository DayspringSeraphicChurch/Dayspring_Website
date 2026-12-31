"""Make cluster discussion guides for uploaded sermons (never live replays) with Google Gemini.
Gemini listens to the audio and writes the guide directly (no full transcript is kept). A second request then
listens again and checks the guide against the recording: that gives the rating. The same request finds the one scripture,
if any, that the preacher used for each highlight. Published guides from before 30 Dec 2026 get theirs from link().

Which messages: see why_not() (from January 2025: every message except prayer meetings; the team decides on unsure ones). The media team can still ask for
any message in Admin -> Discussion guides or the audio library (a 'pending' row): those skip the rule.

Rating (0-100) = the lower of certainty (is each point really in the recording, and, below HEARD_ENOUGH, how clearly it could be heard) and
cleanliness (spelling, grammar, ready to read). Above PUBLISH_ABOVE it is published at once; otherwise it waits in
Admin -> Discussion guides with notes on what to look at. Before that the AI gets one go at correcting the guide from
those notes, and it is rated again. A guide the team chose to hold is rated, never published.

Nothing needs a manual retry: when Gemini's free daily allowance is used up the run stops and the next runs carry
on after it resets (midnight Pacific, 9 AM in Lagos in winter). Other errors are tried again the next day, and only
after MAX_TRIES tries does a message show as failed.

Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY, optional GEMINI_MODEL, PER_RUN.
"""
import json, os, re, subprocess, tempfile, time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import requests

SB = os.environ['SUPABASE_URL'].rstrip('/')
KEY = os.environ['SUPABASE_SERVICE_ROLE_KEY']
GEMINI = os.environ.get('GEMINI_API_KEY', '')
# Each model has its own free allowance (about 20 requests a day), so more models clear the queue faster. One that is
# busy, used up or not offered to us is passed over for the next. The five added on 29 Dec 2026 each caught
# a false point planted in a guide. Not the "lite" ones: they are quick, but got scriptures wrong, writing and checking.
MODELS = list(dict.fromkeys([os.environ.get('GEMINI_MODEL') or 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-helium', 'gemini-4-helium',
                             'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.7-flash']))
# Songs (choir renditions, hymns) are not sermons: nothing to transcribe.
MUSIC = re.compile(r'\b(hymn|choir|chior|rendition|ministration|minstration|song|special number|praise session|worship session)s?\b', re.I)
PER_RUN = int(os.environ.get('PER_RUN', '12'))
MAX_MIN = int(os.environ.get('MAX_MINUTES', '200'))  # 3 h 20 min, set by the church; the team decides on anything longer
MIN_MIN = 10  # shorter ones have mostly been songs: the team decides
AI_MAX_MIN = 240  # beyond this it would have to be played at more than twice the speed
PLAY_WITHIN = 120  # minutes; the free tier limits audio per minute: a 132-minute message was refused by one model on 29 Dec 2026
MAX_TRIES = 5
PUBLISH_ABOVE = 92
HEARD_ENOUGH = 80  # percent of the preaching the checker could hear; only below this does the sound lower the rating
ANSWER_WITHIN = 6 * 60  # seconds for one answer; most take one to three minutes
START_WITHIN = 40 * 60  # seconds: no new message is started later than this into a run
H = {'apikey': KEY, 'Authorization': f'Bearer {KEY}', 'Content-Type': 'application/json'}

# ---- which messages get a guide --------------------------------------------------------------------------------
RULE_FROM = '2025-01-01'
OUTSIDE = 'outside the guide rule so far'  # looked at again each run: the title may be corrected later
SPECIAL = re.compile(r"\b(camp|nehemiah|gap\s*'?\s*\d{2,4}|isc|swc|flc|word\s*feast|miracle service|holy ghost service|impartation"
                     r"|vigil|convergence|retreat|easter|christmas|carol|shiloh?|fasting|spec\w*al (prayer|service|programme|program)"
                     r"|7 hours|convention|conference|revival|thanksgiving|cross\s?over|anniversary)\b", re.I)
UNSURE = 'unsure: '  # waits under "Is it a message?" in Admin -> Discussion guides until the team says yes or no
# Prayer gatherings get no guide unless the title also names a special service.
PRAYER = re.compile(r'\b(prayer (meeting|hour)|travell?ing prayer|nmnm|new morning new mercy|tuesday service)\b', re.I)
MONTH = r'(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
DATE = re.compile(rf'\b\d{{1,2}}(st|nd|rd|th)?\s*(of\s+)?{MONTH}\b[\s.,]*(\d{{2,4}})?|\b\d{{1,4}}[/-]\d{{1,2}}[/-]\d{{2,4}}\b', re.I)
TOO_LONG = UNSURE + 'longer than 4 hours, so it must be split before the AI can listen'
PREACHER = re.compile(r'\b(pst|pastor|prophet|pro|min|minister|bro|sis|dr|rev|evang|evangelist|apostle)\b.*', re.I)
WEEKDAY = re.compile(r'\b(sun|mon|tues|wednes|thurs|fri|satur)day\b', re.I)


def why_not(row):
    """None if the message gets a guide; otherwise why not. What starts with UNSURE is for the team to decide."""
    title, minutes = (row.get('title') or '').replace('_', ' '), (row.get('duration') or 0) / 60
    song, special = MUSIC.search(title), SPECIAL.search(title)
    if song and minutes < 20:
        return 'song, not a sermon'
    if row['posted_at'] < RULE_FROM or PRAYER.search(title) and not special:
        return OUTSIDE
    if minutes > AI_MAX_MIN:
        return TOO_LONG
    if minutes > MAX_MIN:
        return UNSURE + 'longer than 3 hours 20 minutes'
    if song:
        return UNSURE + 'the title sounds like a song'
    if re.search(r'\bunit presentation\b', title, re.I):
        return UNSURE + 'unit presentation'
    if 0 < minutes < MIN_MIN:
        return UNSURE + 'shorter than 10 minutes'
    if not special and not re.search('[a-z]', PREACHER.sub('', WEEKDAY.sub('', DATE.sub(' ', title))), re.I):
        return UNSURE + 'the title does not say what it is'
    return None


PROMPT = """Listen to this sermon from Dayspring Seraphic Church (Cherubim & Seraphim), Akure, Nigeria. Speech is mostly
Nigerian English, sometimes Yoruba. Do NOT transcribe it. Write a discussion guide from it for clusters (the church's small home groups; say "cluster", never "home cell"), in the preacher's
own ideas (never invent points he did not make). Plain, warm English. Return ONLY JSON:
{"summary": ["..."], "highlights": [{"point": "...", "detail": "..."}], "scriptures": ["..."],
 "starter": "...", "highlightQuestions": ["..."], "additionalQuestions": ["..."],
 "prayerPrompt": "...", "prayer": "...", "topics": ["..."]}
- summary: <PARAGRAPHS> short paragraphs (each a string) saying what the message is about and its main call.
- highlights: the <POINTS> main points in the order preached; point = one sentence, detail = 1-2 sentences explaining it.
  Cover the whole message to the end: every section the preacher spent real time on gets a point.
- scriptures: every Bible passage read or referred to, as "John 3:16" or "Matthew 1:17-25". Give only the verses really read
  or quoted; if only the chapter was named, give the chapter ("Deuteronomy 28"). Never add one that merely fits.
- starter: one easy conversation starter question linked to the theme.
- highlightQuestions: <POINTS> questions, one following each highlight, that help people apply it.
- additionalQuestions: 2-3 deeper questions.
- prayerPrompt: one or two sentences inviting the group to share prayer requests linked to the message.
- prayer: a short closing prayer (3-5 sentences) the group can say together.
- topics: 3-8 one or two word topics (e.g. "faith", "prayer", "marriage").
If the recording is mostly music or singing with no real message, return {"summary": [], "music": true}."""


CHECK = """Listen to this recording from Dayspring Seraphic Church, Akure, Nigeria (Nigerian English, sometimes Yoruba).
Below is a discussion guide that was written from it. It may be published without anyone reading it, so check it
strictly against what is really said in the recording. Do not assume the guide is right. Return ONLY JSON:
{"items": [{"id": "H1", "verdict": "yes|partly|no", "heard": "...", "issue": "..."}],
 "links": {"H1": ""},
 "audible": 0, "cleanliness": 0, "concerns": [{"about": "...", "issue": "...", "major": true}]}
- items: one entry for EVERY id in "to_check". yes = the preacher clearly says this; partly = some of it is said, or it is
  stretched; no = not said, wrong, or you cannot find it. For a scripture: was that passage read or referred to? A whole
  chapter ("Deuteronomy 28") is yes if the chapter was named.
  heard = about when, and in a few words what is said. issue = what is wrong, in one plain sentence (empty for yes).
- links: for each highlight (every H id), its scripture. <VERSE>
- audible: 0-100, how much of the preaching you could hear and understand well enough to judge.
- cleanliness: 0-100, how ready the whole guide is to read: spelling, grammar, complete sentences, clear questions, no repetition.
- concerns: anything else a pastor should look at. major = true if it should not go on a public website unread: a main point of
  the message is missing, a question or prayer teaches something the preacher did not, private details about a person who is
  not a public figure (health, money, family, a testimony with a name), or anything hurtful. Empty list if there is nothing.

The guide:
"""


VERSE = """The one scripture from the guide's own list, copied exactly, that the preacher read or referred to while making
  that point. If there were several, the one the point rests on most. Never one that merely fits: leave it empty ("") if the
  preacher used none for that point."""

LINK = """Listen to this recording from Dayspring Seraphic Church, Akure, Nigeria (Nigerian English, sometimes Yoruba).
Below are the main points of a discussion guide written from it, and the scriptures used in the message. For every point, find
where the preacher makes it. Return ONLY JSON: {"items": [{"id": "H1", "heard": "...", "scripture": ""}]}
- heard: about when, and in a few words what is said.
- scripture: """ + VERSE + """

The points and the scriptures:
"""


CORRECT = """

A guide was already written from this recording, and someone who listened again left notes on it. Both are below. Listen to the
recording yourself and return the whole guide, corrected, in the same JSON:
- Act on every note you find to be right: take out or reword what was not said, add the sections that are missing, correct or
  remove scriptures. If a note is wrong, leave that part as it is.
- Leave out private details about people who are not public figures.
- Keep everything that was already right, and keep one question for each highlight.

"""


def writing_prompt(row):
    """A two-hour message needs more points than a short one."""
    minutes = (row.get('duration') or 0) / 60
    points, paragraphs = ('3-5', '1-2') if minutes <= 45 else ('5-7', '2') if minutes <= 90 else ('6-9', '2-3')
    return PROMPT.replace('<POINTS>', points).replace('<PARAGRAPHS>', paragraphs)


def sb(method, path, **kw):
    r = requests.request(method, f'{SB}/rest/v1/{path}', headers={**H, **kw.pop('headers', {})}, timeout=60, **kw)
    r.raise_for_status()
    return r.json() if r.text else None


def now():
    return datetime.now(timezone.utc)


def tomorrow():
    """Just after Gemini's free daily allowance resets (midnight Pacific)."""
    pacific = now().astimezone(ZoneInfo('America/Los_Angeles'))
    return (pacific.replace(hour=0, minute=10, second=0, microsecond=0) + timedelta(days=1)).astimezone(timezone.utc).isoformat()


def save(row, **fields):
    """Write the row, unless the team changed it while we were listening. True if saved."""
    fields['updated_at'] = now().isoformat()
    back = {'Prefer': 'return=representation'}
    if row.get('tx'):
        got = sb('PATCH', 'audio_transcripts', params={'audio_id': f"eq.{row['id']}", 'updated_at': f"eq.{row['tx']['updated_at']}"}, json=fields, headers=back)
    else:
        got = sb('POST', 'audio_transcripts', json={'audio_id': row['id'], **fields}, headers={'Prefer': 'return=representation,resolution=ignore-duplicates'})
    if not got:
        print('  changed by the team meanwhile: left alone', flush=True)
        return False
    row['tx'] = got[0]
    return True


def todo():
    """Messages to work on: new uploads and those asked for by the team, then written guides that only need a rating
    or a correction (one or two requests, and they can be published), then everything else. Each group newest message first."""
    have = {r['audio_id']: r for r in sb('GET', 'audio_transcripts?select=audio_id,status,error,rating,held,concerns,corrections,tries,retry_at,updated_at,model'
            ',first_point:guide->highlights->0->>point,linked:guide->highlights->0->>scripture')}
    rows = sb('GET', 'audio_messages?select=id,title,duration,posted_at,size,mime,file_id,audio_url&hidden=is.false'
              '&or=(source.is.null,source.neq.replay)&order=posted_at.desc&limit=1000')
    first, drafts, rest = [], [], []
    for r in rows:
        t = r['tx'] = have.get(r['id'])
        if t and t['retry_at'] and datetime.fromisoformat(t['retry_at']) > now():
            continue
        if not t or (t['status'] == 'skipped' and t['error'] == OUTSIDE):
            why = why_not(r)
            if not why:
                first.append(r)
            elif not t or why != OUTSIDE:
                save(r, status='skipped', error=why)
        elif t['status'] == 'pending' and (r.get('duration') or 0) > AI_MAX_MIN * 60:
            save(r, status='skipped', error=TOO_LONG)
        elif t['status'] == 'pending':
            (rest if t['error'] or t['tries'] else first).append(r)
        elif (t['status'] == 'ready' and t['rating'] is None or to_correct(t) or to_link(t)) and t['tries'] < MAX_TRIES:
            (rest if to_link(t) else drafts).append(r)
    return first + drafts + rest  # each newest first, as the messages were read


class NotYet(Exception):
    """The recording isn't there yet."""


class Busy(Exception):
    """Gemini is overloaded: try at the next run."""


class UsedUp(Exception):
    """Today's free allowance is finished on every model."""


def source_url(row):
    # Big files: the archive.org copy (audio_url). Small Telegram files: download through the Bot API.
    if row.get('audio_url'):
        return row['audio_url']
    tok = os.environ.get('TELEGRAM_BOT_TOKEN', '')
    if not row.get('file_id') or not tok:
        raise NotYet('no audio file yet')
    f = requests.get(f'https://api.telegram.org/bot{tok}/getFile', params={'file_id': row['file_id']}, timeout=60).json()
    if not f.get('ok'):
        raise NotYet('waiting for the archive copy (file too big for the bot)')
    return f"https://api.telegram.org/file/bot{tok}/{f['result']['file_path']}"


def gemini_upload(path, mime):
    size = os.path.getsize(path)
    start = requests.post(f'https://generativelanguage.googleapis.com/upload/v1beta/files?key={GEMINI}',
                          headers={'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
                                   'X-Goog-Upload-Header-Content-Length': str(size), 'X-Goog-Upload-Header-Content-Type': mime,
                                   'Content-Type': 'application/json'},
                          json={'file': {'display_name': os.path.basename(path)}}, timeout=60)
    start.raise_for_status()
    url = start.headers['X-Goog-Upload-URL']
    with open(path, 'rb') as f:
        up = requests.post(url, headers={'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize'}, data=f, timeout=900)
    up.raise_for_status()
    info = up.json()['file']
    for _ in range(60):  # wait until Gemini has processed the audio
        if info.get('state') == 'ACTIVE':
            return info
        time.sleep(5)
        info = requests.get(f"https://generativelanguage.googleapis.com/v1beta/{info['name']}?key={GEMINI}", timeout=30).json()
    raise RuntimeError('Gemini did not finish processing the file')


def why_429(res):
    """Gemini names the limit that was hit, such as GenerateRequestsPerDayPerProjectPerModel-FreeTier."""
    try:
        return ' '.join(v.get('quotaId', '') for d in res.json()['error'].get('details', []) for v in d.get('violations', []))
    except Exception:  # noqa: BLE001
        return ''


USED, GONE = set(), set()  # models finished for today / not offered to us, remembered for this run


def ask(info, prompt, order, fits=lambda out: True):
    """Send the recording and a prompt; returns (answer, model). An answer that doesn't fit is passed over for the next model."""
    body = {'contents': [{'parts': [{'file_data': {'mime_type': info['mimeType'], 'file_uri': info['uri']}}, {'text': prompt}]}],
            'generationConfig': {'responseMimeType': 'application/json', 'temperature': 0.2, 'maxOutputTokens': 16384}}
    busy, again, bad = set(), None, []
    # A busy model is not asked again straight away: refused requests seem to eat into its allowance too.
    for model in [*order, None, *order]:
        if len(bad) == 3:  # it is this recording, not the model: don't spend the whole day's allowance on it
            break
        if model is None:  # everything asked once: wait before a second go at the busy ones
            if not busy:
                break
            time.sleep(90)
            again, busy = busy, set()
            continue
        if model in USED | GONE or again is not None and model not in again:
            continue
        try:
            res = requests.post(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI}', json=body, timeout=ANSWER_WITHIN)
        except requests.Timeout:  # three that hung for 15 minutes each once took a whole run
            print(f'  {model}: no answer in {ANSWER_WITHIN // 60} minutes', flush=True)
            bad.append('no answer in time')
            continue
        limit = why_429(res) if res.status_code == 429 else ''
        if res.status_code in (500, 502, 503, 504) or 'PerMinute' in limit and 'PerDay' not in limit:
            busy.add(model)
            print(f'  {model} busy ({res.status_code} {limit})', flush=True)
            continue
        if res.status_code == 429:
            print(f'  {model}: allowance used up ({limit or "no limit named"})', flush=True)
            USED.add(model)
            continue
        if res.status_code == 404:
            print(f'  {model}: not offered to us (404)', flush=True)
            GONE.add(model)
            continue
        res.raise_for_status()
        cand = (res.json().get('candidates') or [{}])[0]
        text = ''.join(p.get('text', '') for p in (cand.get('content') or {}).get('parts', []) if not p.get('thought'))
        try:
            out = json.loads(text)
        except ValueError:
            out = None
        if isinstance(out, list) and out:  # some models leave out the object around it
            out = {'items': out} if isinstance(out[0], dict) and 'id' in out[0] else out[0]
        if not isinstance(out, dict) or not fits(out):
            bad.append(f"incomplete answer from the AI ({cand.get('finishReason')})")
            print(f'  {model}: {bad[-1]}', flush=True)
            continue
        return out, model
    if len(GONE) == len(MODELS):
        raise SystemExit('None of the Gemini models are offered to this key any more: update MODELS.')
    if len(bad) == 3 or bad and not busy:
        raise ValueError(bad[-1])
    raise Busy('Gemini is busy') if busy else UsedUp()


def texts(v):
    return [str(x).strip() for x in (v if isinstance(v, list) else []) if str(x).strip()]


def clean_guide(out):
    return {'summary': texts(out.get('summary')), 'scriptures': texts(out.get('scriptures')),
            'highlights': [{'point': str(h['point']).strip(), 'detail': str(h.get('detail') or '').strip()} for h in (out.get('highlights') or []) if isinstance(h, dict) and h.get('point')],
            'starter': str(out.get('starter') or '').strip(), 'highlightQuestions': texts(out.get('highlightQuestions')),
            'additionalQuestions': texts(out.get('additionalQuestions')), 'prayerPrompt': str(out.get('prayerPrompt') or '').strip(),
            'prayer': str(out.get('prayer') or '').strip()}


def check_items(guide):
    """{id: (label for the team, text to check)}"""
    items = {f'S{i}': (f'Summary, paragraph {i}', x) for i, x in enumerate(guide.get('summary') or [], 1)}
    items |= {f'H{i}': (f'Highlight {i}', f"{h.get('point', '')} {h.get('detail') or ''}".strip()) for i, h in enumerate(guide.get('highlights') or [], 1)}
    return items | {f'R{i}': (f'Scripture: {x}', x) for i, x in enumerate(guide.get('scriptures') or [], 1)}


def with_verses(guide, out):
    """The guide with one scripture, or '', on each highlight. Only one from its own list, and not one the checker didn't hear."""
    said = {str(x.get('id')): x for x in (out.get('items') or []) if isinstance(x, dict)}
    plain = lambda x: re.sub(r'[^a-z0-9:,-]', '', str(x or '').lower().replace('\u2013', '-').replace('psalms', 'psalm'))
    links = out.get('links') if isinstance(out.get('links'), dict) else {k: x.get('scripture') for k, x in said.items()}
    known = {plain(x): x for i, x in enumerate(guide.get('scriptures') or [], 1) if str((said.get(f'R{i}') or {}).get('verdict')).lower() != 'no'}
    return {**guide, 'highlights': [{**h, 'scripture': h.get('scripture') or known.get(plain(links.get(f'H{i}')), '')}
                                    for i, h in enumerate(guide.get('highlights') or [], 1)]}


def percent(v):
    try:
        return max(0, min(100, int(float(v))))
    except (TypeError, ValueError):
        return 0  # no figure given: never publish on a guess


def answered(out, wanted):
    """Is there an entry for every id? Leaving some out says nothing about the guide, so another model is asked."""
    return set(wanted) <= {str(x.get('id')) for x in (out.get('items') or []) if isinstance(x, dict)}


def rate(guide, out):
    """The checker says what it heard; the figures are worked out here. Anything it leaves out counts against the guide."""
    items = check_items(guide)
    said = {str(x.get('id')): x for x in (out.get('items') or []) if isinstance(x, dict)}
    points, notes, stop = 0.0, [], not guide.get('summary') or not guide.get('highlights')
    if stop:
        notes.append({'about': 'Guide', 'issue': 'The summary or the highlights are missing.'})
    for key, (label, _) in items.items():
        x = said.get(key) or {}
        verdict, issue = str(x.get('verdict')).lower(), str(x.get('issue') or '').strip()
        if verdict == 'yes' and str(x.get('heard') or '').strip():
            points += 1
        elif verdict in ('yes', 'partly'):
            points += 0.5
            notes.append({'about': label, 'issue': issue or 'Only partly heard in the recording.'})
        else:
            stop = True
            notes.append({'about': label, 'issue': issue or 'Not found in the recording.'})
    for c in out.get('concerns') or []:
        if isinstance(c, dict) and c.get('issue'):
            stop = stop or c.get('major') is not False
            notes.append({'about': str(c.get('about') or 'Guide').strip(), 'issue': str(c['issue']).strip()})
    audible, cleanliness = percent(out.get('audible')), percent(out.get('cleanliness'))
    if audible < HEARD_ENOUGH:
        notes.append({'about': 'Recording', 'issue': f'Only about {audible}% of the preaching could be heard clearly.'})
    if cleanliness <= PUBLISH_ABOVE:
        notes.append({'about': 'Wording', 'issue': 'The spelling, grammar or wording needs a read-through.'})
    certainty = int(100 * points / max(1, len(items)))
    if audible < HEARD_ENOUGH:
        certainty = min(certainty, audible)
    if stop:  # one point that was never preached is enough to need a person, however many others are right
        certainty = min(certainty, 85)
    return {'rating': min(certainty, cleanliness), 'certainty': certainty, 'cleanliness': cleanliness, 'concerns': notes[:20]}


def to_correct(tx):
    """Rated too low to publish, with notes the AI can act on, and not corrected before. Never one the team has in hand."""
    return (tx['status'] == 'ready' and tx['rating'] is not None and tx['rating'] <= PUBLISH_ABOVE and not tx['held']
            and not tx['corrections'] and any(c.get('about') != 'Recording' for c in tx['concerns'] or []))


def speed(row):
    """Long recordings are played to the AI a little faster, to fit PLAY_WITHIN."""
    return max(1, round((row.get('duration') or 0) / 60 / PLAY_WITHIN + 0.005, 2))


def faster(path, by):
    out = path[:-4] + '-fast.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', '-filter:a', f'atempo={by}', out],
                   check=True, timeout=900)
    return out


def check(row, info):
    guide = sb('GET', f"audio_transcripts?select=guide&audio_id=eq.{row['id']}")[0]['guide'] or {}
    ask_about = {'to_check': {k: v for k, (_, v) in check_items(guide).items()},
                 'also_read': {k: guide.get(k) for k in ('starter', 'highlightQuestions', 'additionalQuestions', 'prayerPrompt', 'prayer')}}
    # Another model than the one that wrote it goes first: a second pair of ears.
    no_times = 'This recording is played faster than it was preached, so never mention times in minutes.\n\n' if speed(row) > 1 else ''
    out, _ = ask(info, no_times + CHECK.replace('<VERSE>', VERSE) + json.dumps(ask_about, ensure_ascii=False), sorted(MODELS, key=lambda m: m == row['tx'].get('model')),
                 fits=lambda out: answered(out, check_items(guide)))
    got = rate(guide, out)
    # "held" is read again as part of saving: save() refuses if the team touched the row meanwhile.
    held = sb('GET', f"audio_transcripts?select=held&audio_id=eq.{row['id']}")[0]['held']
    publish = got['rating'] > PUBLISH_ABOVE and not held
    if save(row, **got, guide=with_verses(guide, out), checked_at=now().isoformat(), error=None, tries=0, retry_at=None,
            **({'status': 'approved', 'approved_at': now().isoformat(), 'approved_by': None} if publish else {})):
        print(f"  rated {got['rating']} (certainty {got['certainty']}, cleanliness {got['cleanliness']}): {'published' if publish else 'waits for the team'}", flush=True)


def to_link(tx):
    """Published before highlights had scriptures. ('linked' is the first highlight's scripture: None = not looked for yet.)"""
    return tx['status'] == 'approved' and tx.get('first_point') is not None and tx.get('linked') is None


def link(row, info):
    """Add the scriptures to a published guide's highlights. Nothing else in it changes."""
    guide = sb('GET', f"audio_transcripts?select=guide&audio_id=eq.{row['id']}")[0]['guide'] or {}
    points = {'points': {k: v for k, (_, v) in check_items(guide).items() if k[0] == 'H'}, 'scriptures': guide.get('scriptures') or []}
    out = ask(info, LINK + json.dumps(points, ensure_ascii=False), turns(row), lambda out: answered(out, points['points']))[0] if points['scriptures'] else {}
    guide = with_verses(guide, out)
    if save(row, guide=guide, tries=0, retry_at=None, error=None):
        print(f"  scriptures on {sum(bool(h['scripture']) for h in guide['highlights'])} of {len(guide['highlights'])} highlights", flush=True)


def write(row, info):
    """True if a guide was written and saved."""
    out, model = ask(info, writing_prompt(row), turns(row))
    if out.get('music') or not out.get('summary'):
        save(row, status='skipped', error='song, not a sermon (no message heard)', tries=0, retry_at=None)
        print('  music only: skipped', flush=True)
        return False
    return keep(row, out, model, corrections=0)


def correct(row, info):
    """One go at putting the checker's notes right. True if saved; it still has to be rated again."""
    tx = sb('GET', f"audio_transcripts?select=guide,concerns,topics&audio_id=eq.{row['id']}")[0]
    out, model = ask(info, writing_prompt(row) + CORRECT + json.dumps({'guide': {**tx['guide'], 'topics': tx['topics']}, 'notes': tx['concerns']}, ensure_ascii=False), turns(row))
    if not clean_guide(out)['summary'] or not clean_guide(out)['highlights']:
        raise ValueError('the corrected guide came back incomplete')
    print('  corrected from the notes', flush=True)
    return keep(row, out, model, corrections=1)


def turns(row):
    """After an error, start with another model."""
    turn = ((row.get('tx') or {}).get('tries') or 0) % len(MODELS)
    return MODELS[turn:] + MODELS[:turn]


def keep(row, out, model, **more):
    guide = clean_guide(out)
    return save(row, **more, status='ready', model=model, error=None, guide=guide, transcript=None, summary=' '.join(guide['summary']),
                key_points=[h['point'] for h in guide['highlights']], scriptures=guide['scriptures'], topics=texts(out.get('topics')),
                rating=None, certainty=None, cleanliness=None, concerns=[], checked_at=None, tries=0, retry_at=None)


def work(row):
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, f"a{row['id']}.mp3")
        with requests.get(source_url(row), stream=True, timeout=300, allow_redirects=True, headers={'User-Agent': 'DayspringTranscribe/1.0'}) as r:
            r.raise_for_status()
            mime = row.get('mime') or (r.headers.get('content-type') or 'audio/mpeg').split(';')[0]
            with open(path, 'wb') as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        if speed(row) > 1:
            print(f'  long recording: played {speed(row)} times as fast', flush=True)
            path, mime = faster(path, speed(row)), 'audio/mpeg'
        info = gemini_upload(path, mime if mime.startswith('audio/') else 'audio/mpeg')
    try:
        tx = row.get('tx') or {}
        if tx and to_link(tx):
            return link(row, info)
        if tx.get('status') != 'ready' and not write(row, info):
            return
        if row['tx']['rating'] is None:
            check(row, info)
        if to_correct(row['tx']) and correct(row, info):
            check(row, info)
    finally:
        requests.delete(f"https://generativelanguage.googleapis.com/v1beta/{info['name']}?key={GEMINI}", timeout=30)


def failed(row, e):
    """Try again tomorrow; after MAX_TRIES it needs a person."""
    tx = row.get('tx') or {}
    tries = (tx.get('tries') or 0) + 1
    msg = str(e) or repr(e)
    for secret in (GEMINI, os.environ.get('TELEGRAM_BOT_TOKEN')):
        msg = msg.replace(secret, '***') if secret else msg
    print(f'  try {tries} did not work: {msg}', flush=True)
    status = tx['status'] if tx.get('status') in ('ready', 'approved') else 'failed' if tries >= MAX_TRIES else 'pending'
    save(row, status=status, error=msg[:500], tries=tries, retry_at=tomorrow())


def main():
    if not GEMINI:
        print('GEMINI_API_KEY is not set in GitHub secrets; nothing to do.')
        return
    start, done = time.monotonic(), 0
    rows = todo()
    print(f'{len(rows)} waiting', flush=True)
    for row in rows:
        if done >= PER_RUN or time.monotonic() - start > START_WITHIN:
            break
        print(f"#{row['id']} {row['title']}", flush=True)
        try:
            work(row)
        except NotYet as e:
            print(f'  later: {e}', flush=True)
            continue
        except Busy:
            print('  Gemini is busy: next run', flush=True)
        except UsedUp:
            print("Today's free allowance is used up; the rest carry on after it resets.", flush=True)
            break
        except Exception as e:  # noqa: BLE001
            failed(row, e)
        done += 1


if __name__ == '__main__':
    main()
