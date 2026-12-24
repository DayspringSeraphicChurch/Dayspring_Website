"""Make home-cell discussion guides for uploaded sermons (never live replays) with Google Gemini.
Gemini listens to the audio and writes the guide directly (no full transcript is kept).

Picks messages from audio_messages that were uploaded (Telegram bot or the admin upload page), are not
hidden, and have no transcript row yet; newest first, a few per run so it stays inside Gemini's free
allowance. Saves the guide (jsonb `guide`) + summary/scriptures/topics (for search) to audio_transcripts with
status 'ready'; the team approves it in Admin -> Discussion guides before visitors see it.

Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY, optional GEMINI_MODEL, PER_RUN, SITE.
"""
import json, os, re, sys, tempfile, time
import requests

SB = os.environ['SUPABASE_URL'].rstrip('/')
KEY = os.environ['SUPABASE_SERVICE_ROLE_KEY']
GEMINI = os.environ.get('GEMINI_API_KEY', '')
MODEL = os.environ.get('GEMINI_MODEL') or 'gemini-3.8-flash'
# If the first model is busy (503) or not available (404), try the next one.
MODELS = list(dict.fromkeys([MODEL, 'gemini-3.5-flash', 'gemini-2.5-flash']))
# Songs (choir renditions, hymns) are not sermons: nothing to transcribe.
MUSIC = re.compile(r'\b(hymn|choir|chior|rendition|ministration|minstration|song|special number|praise session|worship session)s?\b', re.I)
SITE = os.environ.get('SITE', 'https://www.dayspringsc.org')
PER_RUN = int(os.environ.get('PER_RUN', '3'))
MAX_MIN = int(os.environ.get('MAX_MINUTES', '150'))  # skip anything longer (not a sermon upload)
H = {'apikey': KEY, 'Authorization': f'Bearer {KEY}', 'Content-Type': 'application/json'}

PROMPT = """Listen to this sermon from Dayspring Seraphic Church (Cherubim & Seraphim), Akure, Nigeria. Speech is mostly
Nigerian English, sometimes Yoruba. Do NOT transcribe it. Write a home-cell discussion guide from it, in the preacher's
own ideas (never invent points he did not make). Plain, warm English. Return ONLY JSON:
{"summary": ["..."], "highlights": [{"point": "...", "detail": "..."}], "scriptures": ["..."],
 "starter": "...", "highlightQuestions": ["..."], "additionalQuestions": ["..."],
 "prayerPrompt": "...", "prayer": "...", "topics": ["..."]}
- summary: 1-2 short paragraphs (each a string) saying what the message is about and its main call.
- highlights: the 3-5 main points in the order preached; point = one sentence, detail = 1-2 sentences explaining it.
- scriptures: every Bible passage read or referred to, as "John 3:16" or "Matthew 1:17-25".
- starter: one easy conversation starter question linked to the theme.
- highlightQuestions: 4-5 questions, one following each highlight, that help people apply it.
- additionalQuestions: 2-3 deeper questions.
- prayerPrompt: one or two sentences inviting the group to share prayer requests linked to the message.
- prayer: a short closing prayer (3-5 sentences) the group can say together.
- topics: 3-8 one or two word topics (e.g. "faith", "prayer", "marriage").
If the recording is mostly music or singing with no real message, return {"summary": [], "music": true}."""


def sb(method, path, **kw):
    r = requests.request(method, f'{SB}/rest/v1/{path}', headers={**H, **kw.pop('headers', {})}, timeout=60, **kw)
    r.raise_for_status()
    return r.json() if r.text else None


def todo():
    # A failure because Gemini was busy (5xx) is tried again on the next run.
    have = sb('GET', 'audio_transcripts?select=audio_id,status,error')
    asked = {r['audio_id'] for r in have if r['status'] == 'pending'}  # the media team pressed "Transcribe"
    done = {r['audio_id'] for r in have
            if r['status'] != 'pending' and not (r['status'] == 'failed' and re.search(r'\b5\d\d\b', r.get('error') or ''))}
    rows = sb('GET', 'audio_messages?select=id,title,duration,source,size,mime,file_id,audio_url&hidden=is.false'
              '&or=(source.is.null,source.neq.replay)&order=posted_at.desc&limit=1000')
    for r in rows:
        r['asked'] = r['id'] in asked
    rows = [r for r in rows if r['id'] not in done]
    return sorted(rows, key=lambda r: not r['asked'])  # requested ones first


class NotYet(Exception):
    pass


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


def transcribe(row):
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, f"a{row['id']}.mp3")
        url = source_url(row)
        with requests.get(url, stream=True, timeout=300, allow_redirects=True, headers={'User-Agent': 'DayspringTranscribe/1.0'}) as r:
            r.raise_for_status()
            mime = row.get('mime') or (r.headers.get('content-type') or 'audio/mpeg').split(';')[0]
            with open(path, 'wb') as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        info = gemini_upload(path, mime if mime.startswith('audio/') else 'audio/mpeg')
        try:
            body = {'contents': [{'parts': [{'file_data': {'mime_type': info['mimeType'], 'file_uri': info['uri']}}, {'text': PROMPT}]}],
                    'generationConfig': {'responseMimeType': 'application/json', 'temperature': 0.2, 'maxOutputTokens': 8192}}
            last = None
            for model in MODELS:
                for wait in (0, 30, 90):
                    time.sleep(wait)
                    res = requests.post(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI}', json=body, timeout=900)
                    if res.status_code in (500, 502, 503, 504):
                        last = res; print(f'  {model} busy ({res.status_code}), waiting', flush=True); continue
                    break
                if res.status_code in (404, 429, 500, 502, 503, 504):  # 429: this model's free allowance is used up: try the next
                    last = res; continue  # model missing or still busy: next model
                res.raise_for_status()
                text = res.json()['candidates'][0]['content']['parts'][0]['text']
                out = json.loads(text); out['_model'] = model
                return out
            last.raise_for_status()
        finally:
            requests.delete(f"https://generativelanguage.googleapis.com/v1beta/{info['name']}?key={GEMINI}", timeout=30)


def main():
    if not GEMINI:
        print('GEMINI_API_KEY is not set in GitHub secrets; nothing to do.')
        return
    done = 0
    for row in todo():
        if done >= PER_RUN:
            break
        if not row['asked'] and row.get('duration') and row['duration'] > MAX_MIN * 60:
            sb('POST', 'audio_transcripts', json={'audio_id': row['id'], 'status': 'skipped', 'error': 'longer than limit'}, headers={'Prefer': 'resolution=merge-duplicates'})
            continue
        if not row['asked'] and MUSIC.search(row.get('title') or ''):
            sb('POST', 'audio_transcripts', json={'audio_id': row['id'], 'status': 'skipped', 'error': 'song, not a sermon'}, headers={'Prefer': 'resolution=merge-duplicates'})
            continue
        print(f"#{row['id']} {row['title']}", flush=True)
        try:
            out = transcribe(row)
            if out.get('music') or not out.get('summary'):
                sb('POST', 'audio_transcripts', headers={'Prefer': 'resolution=merge-duplicates'},
                   json={'audio_id': row['id'], 'status': 'skipped', 'error': 'song, not a sermon (no message heard)'})
                print('  music only: skipped', flush=True)
                done += 1
                continue
            lst = lambda k: [str(x).strip() for x in (out.get(k) or []) if str(x).strip()]
            guide = {'summary': lst('summary'), 'scriptures': lst('scriptures'),
                     'highlights': [{'point': str(h.get('point', '')).strip(), 'detail': str(h.get('detail', '')).strip()} for h in (out.get('highlights') or []) if isinstance(h, dict) and h.get('point')],
                     'starter': str(out.get('starter') or '').strip(), 'highlightQuestions': lst('highlightQuestions'),
                     'additionalQuestions': lst('additionalQuestions'), 'prayerPrompt': str(out.get('prayerPrompt') or '').strip(),
                     'prayer': str(out.get('prayer') or '').strip()}
            sb('POST', 'audio_transcripts', headers={'Prefer': 'resolution=merge-duplicates'}, json={
                'audio_id': row['id'], 'status': 'ready', 'model': out.get('_model', MODEL), 'error': None,
                'guide': guide, 'transcript': None, 'summary': ' '.join(guide['summary']),
                'key_points': [h['point'] for h in guide['highlights']], 'scriptures': guide['scriptures'], 'topics': lst('topics'),
                'updated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())})
            print('  done', flush=True)
        except NotYet as e:
            print(f'  later: {e}', flush=True)
            continue
        except Exception as e:  # noqa: BLE001
            print(f'  FAILED: {e!r}'.replace(GEMINI, '***'), flush=True)
            if '429' in str(e) or 'RESOURCE_EXHAUSTED' in str(e):
                print('Gemini allowance used up for now; the rest wait for the next run.')
                break
            sb('POST', 'audio_transcripts', headers={'Prefer': 'resolution=merge-duplicates'},
               json={'audio_id': row['id'], 'status': 'failed', 'error': str(e).replace(GEMINI, '***')[:500]})
        done += 1


if __name__ == '__main__':
    main()
