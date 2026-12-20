"""Copy Telegram audio to the church's Internet Archive account (all of it, so every message can
play and download from one place; it matters most for sermons over 20 MB).

Telegram's Bot API only lets bots fetch files up to 20 MB, so the website can't play
longer sermons straight from Telegram. This script runs on GitHub Actions
(.github/workflows/archive-audio.yml). For each such audio it:
  1. downloads it over Telegram's full (MTProto) connection, which allows up to 2 GB,
     signed in as the same bot;
  2. uploads the original file to archive.org;
  3. saves the archive.org link in Supabase (audio_messages.audio_url), so the Listen
     page plays it from there.

Settings (GitHub → Settings → Secrets and variables → Actions):
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_BOT_TOKEN,
  TELEGRAM_API_ID, TELEGRAM_API_HASH, IA_ACCESS_KEY, IA_SECRET_KEY
"""

import asyncio
import os
import re
import sys
import tempfile
import time
import urllib.parse

import requests
from internetarchive import upload
from pyrogram import Client

BIG = 20 * 1024 * 1024          # same limit the website uses
MAX_PER_RUN = int(os.environ.get('MAX_PER_RUN', '15'))
TIME_BUDGET = 45 * 60            # stop starting new files after 45 minutes

SB_URL = os.environ['SUPABASE_URL'].rstrip('/')
SB_KEY = os.environ['SUPABASE_SERVICE_ROLE_KEY']
SB_HEADERS = {'apikey': SB_KEY, 'Content-Type': 'application/json'}
if SB_KEY.startswith('eyJ'):     # legacy JWT keys also want the Authorization header
    SB_HEADERS['Authorization'] = f'Bearer {SB_KEY}'

EXT = {'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/m4a': '.m4a',
       'audio/aac': '.aac', 'audio/ogg': '.ogg', 'audio/opus': '.ogg', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
       'audio/amr': '.amr', 'audio/flac': '.flac'}


def pending():
    r = requests.get(
        f'{SB_URL}/rest/v1/audio_messages',
        params={'select': 'id,file_id,file_unique,title,performer,caption,posted_at,mime,size,tg_chat,tg_msg',
                'audio_url': 'is.null', 'hidden': 'is.false',
                'order': 'posted_at.desc', 'limit': str(MAX_PER_RUN)},
        headers=SB_HEADERS, timeout=30)
    r.raise_for_status()
    return r.json()


UPLOADS = '/storage/v1/object/public/audio-uploads/'


def staged():
    """Admin uploads (Supabase Storage) and Seraphmedia replays (kept 14 days there): copy to archive.org."""
    r = requests.get(
        f'{SB_URL}/rest/v1/audio_messages',
        params={'select': 'id,file_id,file_unique,title,performer,caption,posted_at,mime,size,audio_url',
                'or': f'(audio_url.like.*{UPLOADS}*,audio_url.like.*seraphmedia.com.ng*)', 'order': 'posted_at.desc', 'limit': str(MAX_PER_RUN)},
        headers=SB_HEADERS, timeout=30)
    r.raise_for_status()
    return r.json()


def remove_staged(url):
    path = url.split(UPLOADS, 1)[1]
    requests.delete(f'{SB_URL}/storage/v1/object/audio-uploads/{path}', headers=SB_HEADERS, timeout=60)


def save_url(row_id, url):
    r = requests.patch(f'{SB_URL}/rest/v1/audio_messages', params={'id': f'eq.{row_id}'},
                       json={'audio_url': url}, headers=SB_HEADERS, timeout=30)
    r.raise_for_status()


def slug(text, n=60):
    s = re.sub(r'[^A-Za-z0-9]+', '-', text).strip('-')
    return (s[:n].rstrip('-') or 'audio')


async def download(app, row, folder):
    """Download by file_id; if Telegram says the reference is stale, re-fetch the original message."""
    try:
        return await app.download_media(row['file_id'], file_name=folder + '/')
    except Exception as e:  # noqa: BLE001
        if not (row.get('tg_chat') and row.get('tg_msg')):
            raise
        print(f'  file_id failed ({e!r}); fetching the message instead')
        msg = await app.get_messages(int(row['tg_chat']), int(row['tg_msg']))
        return await app.download_media(msg, file_name=folder + '/')


REQUIRED = ['SUPABASE_SERVICE_ROLE_KEY', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_API_ID', 'TELEGRAM_API_HASH', 'IA_ACCESS_KEY', 'IA_SECRET_KEY']


async def main():
    missing = [k for k in REQUIRED if not os.environ.get(k, '').strip()]
    if missing:
        sys.exit('Missing GitHub secret(s): ' + ', '.join(missing) + ' — check the names in Settings → Secrets and variables → Actions.')
    rows = staged() + [r for r in pending() if r.get('file_id')]
    if not rows:
        print('Nothing to archive.')
        return
    print(f'{len(rows)} audio file(s) to archive.')

    started = time.time()
    failures = 0
    app = Client('dayspring', api_id=int(os.environ['TELEGRAM_API_ID']), api_hash=os.environ['TELEGRAM_API_HASH'],
                 bot_token=os.environ['TELEGRAM_BOT_TOKEN'], in_memory=True, no_updates=True)
    async with app:
        for row in rows:
            if time.time() - started > TIME_BUDGET:
                print('Time budget reached; the rest will be done on the next run.')
                break
            print(f"#{row['id']} {row['title']} ({(row['size'] or 0) / 1e6:.0f} MB)")
            with tempfile.TemporaryDirectory() as folder:
                try:
                    if UPLOADS in (row.get('audio_url') or '') or 'seraphmedia.com.ng' in (row.get('audio_url') or ''):
                        path = os.path.join(folder, os.path.basename(row['audio_url'].split('?')[0]))
                        with requests.get(row['audio_url'], stream=True, timeout=300,
                                          headers={'User-Agent': 'Mozilla/5.0 (compatible; DayspringArchive/1.0; +https://www.dayspringsc.org)', 'Referer': 'https://www.seraphmedia.com.ng/'}) as resp:
                            resp.raise_for_status()
                            with open(path, 'wb') as fh:
                                for chunk in resp.iter_content(1 << 20):
                                    fh.write(chunk)
                    else:
                        path = await download(app, row, folder)
                    ext = os.path.splitext(path)[1].lower() or EXT.get((row.get('mime') or '').lower(), '.mp3')
                    date = (row.get('posted_at') or '')[:10]
                    name = f"{slug(row['title'])}{('-' + date) if date else ''}{ext}"
                    ident = f"dayspringsc-audio-{row['id']}-{re.sub(r'[^A-Za-z0-9_-]', '', row['file_unique'])}"
                    meta = {
                        'mediatype': 'audio',
                        'collection': 'opensource_audio',
                        'title': row['title'],
                        'creator': row.get('performer') or 'Dayspring Seraphic Church',
                        'date': date,
                        'description': (row.get('caption') or '') + '\n\nDayspring Seraphic Church, Akure. https://www.dayspringsc.org',
                        'subject': ['sermon', 'Dayspring Seraphic Church', 'Akure'],
                        'language': 'eng',
                    }
                    res = upload(ident, files={name: path}, metadata=meta, retries=5, retries_sleep=20, checksum=True, request_kwargs={'timeout': 900},
                                 access_key=os.environ['IA_ACCESS_KEY'].strip(), secret_key=os.environ['IA_SECRET_KEY'].strip())
                    bad = [r for r in res if (getattr(r, 'status_code', None) or 200) >= 300]  # None = already there (checksum match)
                    if bad:
                        raise RuntimeError(f'archive.org upload failed: {bad[0].status_code} {bad[0].text[:200]}')
                    url = f'https://archive.org/download/{ident}/{urllib.parse.quote(name)}'
                    # New archive.org items take a few minutes to start serving; wait so the site never links to a 404.
                    for _ in range(20):
                        try:
                            if requests.head(url, allow_redirects=True, timeout=30).status_code == 200:
                                break
                        except requests.RequestException:
                            pass
                        time.sleep(15)
                    old = row.get('audio_url') or ''
                    save_url(row['id'], url)
                    if UPLOADS in old:
                        remove_staged(old)  # free the Supabase storage now it's on archive.org
                    print(f'  done → {url}')
                except Exception as e:  # noqa: BLE001 — keep going with the others
                    failures += 1
                    print(f'  FAILED: {e!r}', flush=True)
                    if 'reduce your request rate' in str(e):
                        print('archive.org asked us to slow down; stopping here, the rest go next run.')
                        break
            time.sleep(8)  # be gentle with archive.org (it rate-limits bursts of uploads)
    if failures:
        sys.exit(1)  # show the run as failed in GitHub so someone notices


if __name__ == '__main__':
    asyncio.run(main())
