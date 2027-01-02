# Dayspring Seraphic Church — website

**Live at <https://www.dayspringsc.org>** (the apex `dayspringsc.org` and the old `dayspringseraphicchurch.org` both redirect here with 308s — keep the old domain in Vercel until at least December 2027).

The church's public website plus the team's admin tools (finance, treasury, attendance, follow-up, e-learning, exams, live chat, Vision 2030 and site settings) in one Astro project.

> **Keeping this file current:** every major change gets a line in the [Change log](#change-log) (newest first) and, where it changes how things work, an update to the matching section below — in the same commit as the change.

---

## Stack

| Layer | What we use | Notes |
|---|---|---|
| Framework | **[Astro](https://astro.build) 7** (TypeScript) | Public pages are `.astro` pages/components with plain TS scripts — no React on them, so they stay light on phones. |
| Styling | **Tailwind CSS 4** with the `tw:` prefix (`src/styles/tw.css`), **`global.css` as fallback** | All public pages use Tailwind; `global.css` keeps the brand variables, base typography, `.btn`/`.section`/`.eyebrow` and the admin/portal pages. See [Styling rules](#styling-rules-public-pages). |
| Admin UI | **React 19** (`@astrojs/react`) + **Tailwind CSS 4** (`@tailwindcss/vite`) + **shadcn/ui** (Radix UI, lucide icons, sonner toasts) | Used only for new admin screens (React "islands", e.g. Admin → Page content). See [React, Tailwind & shadcn rules](#react-tailwind--shadcnui-rules). |
| Hosting | **Vercel** via `@astrojs/vercel` 11 | `output: 'server'` with **ISR**: pages are drawn on first visit, cached, and refreshed at most once a minute. `/api/*` and `/ics/*` always run fresh. Push to `main` → live in about 70 s. |
| Database & sign-in | **Supabase** (Postgres + Auth + Realtime + Storage), project `dtypthmohkihaqvwocnz`, eu-west-1 | Row-level security everywhere; team access through `has_access(section)`. |
| AI | **Google Gemini** (`GEMINI_API_KEY`) | Sermon transcripts and discussion guides, announcements sorting, receipt/bank-statement reading, exam papers and marking, letter proofreading, prayer-excerpt checks. |
| Messaging | **Telegram bot** | Sermon audio from the channel, NMNM (New Morning New Mercy) excerpts, "we're live" posts, team alerts. |
| Forms / backups | **Google Apps Script + Google Sheets** (`setup/*.gs`) | Form e-mails, the "Dayspring Website Responses" sheet, first-timer/class sync, nightly finance backup, bank alert e-mails. |
| Notifications | Web Push (VAPID, `web-push`) | "Notify me when we go live". |
| Live audio | Seraphmedia stream | Our own player on `/live/`. |
| Other libraries | `@supabase/supabase-js`, `chart.js`, `ical.js`, `sharp` (images), `@astrojs/sitemap` | Fonts: Libre Baskerville + DM Sans (self-hosted via Fontsource). |
| DNS | Cloudflare (DNS only, not proxied) | `A @ 216.198.79.1`, `CNAME www → …vercel-dns-017.com`. |

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs to .vercel/output (static files + functions)
```

For a local build without the real database: `PUBLIC_SUPABASE_URL=https://test.supabase.co PUBLIC_SUPABASE_ANON_KEY=testkey npx astro build` (pages fall back to the built-in values).

---

## How content gets onto the site

1. **Admin → Site settings** (`/Jay-of-clay-09/settings/`, section `settings`) — church name & description, contact numbers, socials, service times, NMNM (New Morning New Mercy) times, branches & exact map pins, the "New here?" bar, giving links & bank accounts, SEO (home title, share picture, keywords, Search Console code, per-page title/description/noindex) and location (geo). Saved in Supabase `site_settings` / `page_seo`. **Live within about a minute — no rebuild.**
2. **Admin → Page content** (`/Jay-of-clay-09/pages/`, section `content`) — the words, lists, photos and section order/on-off of each editable page (Homepage, What to Expect, Vision 2030, About Us, Leadership, Our History, School of Ministry admissions & faculty, Mission & Vision, Statement of Faith, Our Pledge, New life in Christ, Give, Ministries, Children’s Church, the three classes, the wording of the salvation/prayer, Plan-your-visit, testimony, book-order, class sign-up and souls-won forms, Footer, 404). Saved in Supabase `page_content` (one row per page, only the changes from the built-in text); photos go to the public Storage bucket `site-media`. **Live within about a minute.**
3. **Admin → Forms** (`/Jay-of-clay-09/forms/`, section `forms`) — build any form (short/long answer, name, phone, email, number, date, dropdown, choice buttons, tick boxes, yes/no, section headings; required; options), publish it at `/forms/<slug>/`, and manage the answers (new / done / archived, team notes, WhatsApp/Call, CSV). Each answer is saved in `form_responses` and, per form, sent as a Telegram alert ("Form responses"), a Google Sheet tab ("Form · <title>") and an e-mail copy. Optional closing date and answer limit.
4. **Admin → Special events** (`/Jay-of-clay-09/events/`, section `events`) — add, edit, hide or delete events: title, dates, kind, venue, theme, scripture, flyer (upload), session times, speakers (with photos), registration link, about, what to expect, programme, giving account, notes, YouTube sermon label. Built-in events (`src/data/events.ts`) can be changed (saved as a row with the same slug in `church_events`), hidden, or put back to the built-in version. Changes reach Special Events, event pages, the homepage "Coming up", Announcements and `.ics` calendar files within a minute.
5. **Admin → Menu** (`/Jay-of-clay-09/menu/`, section `settings`) — the top menu (items and dropdown links) and the phone menu (sections, links, lines, icons). The Special Events dropdown can fill itself with the next N events (on by default); links to hidden/removed events are dropped automatically. Saved as `site_settings` keys `nav`, `drawer`, `menu_options`.
6. **Built-in defaults** live in `src/data/site.ts`. An empty field in Site settings means "use the default". *Back to built-in values* removes the saved row.
7. **Other admin tools** write straight to Supabase (announcements, letters, testimonies, Vision 2030, e-learning, finance…), and the pages read them in the browser or on the server.
8. **Code-only content** (for now): the Vision 2030 prayer manual (`src/data/vision.ts`), the Live and Sermons pages (mostly filled automatically), and anything not listed in Page content. These move into the CMS in later stages (see [Roadmap](#roadmap)).

### 2027-01-02 — Speaking controls open and hide with a small button
- On `/live/`, an approved speaker's phone now shows a small **Speak on the live** button. It opens and hides the controls at any time, so the link isn't needed again. The controls open by themselves only when someone comes by a speaker's link, and can't be hidden while the person is on stage or waiting to come on. "Use the ordinary way" is now only on `/speak/`.

### 2027-01-02 — The live no longer depends on one person, and one link for all speakers
- **Carries on:** Seraphmedia now keeps a live on air while anyone is on stage, when the device that started it goes off or leaves. Speakers can come on during that time too, and their page says they are keeping it on air. With nobody on stage it ends after 5 minutes; after 30 minutes if nobody speaks.
- **Admin → Go live:** a green, orange or red line says whether the live would survive a drop. **Take over the live** moves it to this device (`POST /api/broadcast.json { action: 'takeover' }`), and opens by itself when the page that ran it is reloaded. The studio's new state `left` counts as still on air. The page also says when the control key may not run the stage yet (the fix is "Turn on all live controls" on Seraphmedia; the key stays the same).
- **One link for the group** (Go live → Approved speakers; table `stage_invite`, SQL: `setup/supabase-stage-invite.sql`): `/live/#join=…` asks for a name once and adds the person to `stage_speakers` with a key of their own, so each can still be switched off. At most 150 people can join this way.
- The speaker's key is now kept in a cookie set by `/api/speaker.json` (400 days, renewed at each visit), because iPhones clear what a page saves itself after 7 days without a visit.

### 2027-01-01 — Speaking from the Live page and the admin
- **Live page:** approved speakers get their Unmute / Mute button on `/live/` itself. Their link now opens the Live page, and after the first time the plain page works on that phone. `/speak/` still works.
- **Admin → Go live:** every leader who signs in can speak from there without being let in ("Your microphone"), and sees how many are listening. The one who started the broadcast mutes in the studio, which already has their microphone.
- The box is `components/live/SpeakerBox.astro` with `scripts/speakerbox.ts`, on top of `scripts/speaker.ts`. `/api/speaker.json` also accepts a sign-in with the `live` section.

### 2027-01-01 — Approved speakers
- Admin → Go live → **Approved speakers** (table `stage_speakers`, SQL: `setup/supabase-stage-speakers.sql`): people who come on stage at any meeting without being let in. Each has their own link, `/speak/#k=…`, which can be switched off or replaced.
- On that link the page is ours (`src/scripts/speaker.ts`), not Seraphmedia's panel: **Get ready** checks the microphone and can be pressed before the live starts; the page then joins by itself, muted, and shows one big Unmute / Mute button. It comes back by itself after a network drop, a reload or a broadcast restart. The sound uses `livekit-client`, loaded only for these links.
- `POST /api/speaker.json` checks the link and accepts the person's request with the control key. If that fails, the request waits for a leader like anyone else's, and "Use the ordinary way" opens the normal panel.

### 2027-01-01 — Who spoke, pinned message, deleting replays
- **Who spoke** (Admin → Go live): each person who came on stage, when they came and left, how often they unmuted and for how long. Seraphmedia only shows the stage as it happens, so speakers' own pages and the Go live page ask `/api/stage-log.json` to look every 10 s, and the 2-minute check is the backup (`src/lib/stageLog.ts`, table `stage_log`, SQL: `setup/supabase-stage-log.sql`). Only the `live` section can read it.
- **Pinned message:** what the host pins on Seraphmedia shows at the top of our live chat while on air.
- **Replays on Seraphmedia** (Admin → Go live): delete one there for good, and hide our copy in the audio library (`/api/seraph-replays.json`). If our own copy isn't on archive.org yet, it must be hidden too, because it still plays from Seraphmedia. The control key needs deleting replays ticked.

### 2027-01-01 — A very simple page for speakers
- `/speak/`: one link to send on WhatsApp. It holds only the stage panel and one plain message that follows what is happening (not started, type your name, waiting to be let in, you are muted, everyone can hear you). It can be opened early and gets ready by itself, and the phone's screen stays on while speaking. Not listed on Google or in the menu.
- **Admin → Go live:** the title is filled in when NMNM or a service is on or about to start, and "Send the speakers' link" shares `/speak/`.

### 2027-01-01 — Speak on the live from our own website
- **Live page:** while we broadcast from a studio, "Speak on this live" shows who is on stage, who is muted and who is speaking, and lets anyone ask to speak, mute, unmute and leave, with no account (`src/scripts/stage.ts`, Seraphmedia's stage panel). Our own sound stops while they are on stage, so they don't hear themselves late.
- **Admin → Go live:** "Who is speaking" opens while on air, for letting people in, muting and moving them off. The control key needs **Run the stage** ticked as well; `POST /api/broadcast.json { action: 'stage' }` gets the panel.
- The microphone may now be used by our pages and Seraphmedia's frames across the site (`vercel.json`): smooth page changes keep the first page's rules, so allowing it on `/live/` alone would fail for anyone who came from another page. The browser still asks each person.
- **Fixed:** Go live could not open the studio, because Seraphmedia sends the link inside `data`.

### 2027-01-01 — Live chat clears even if the 2-minute check was not running
- After the crossover service the chat stayed up. The check (cron-job.org) made no calls from 11 PM to 5 AM, so `live_seen.seen_at` stopped at 11:26 PM and only messages before 11:56 PM cleared. Seraphmedia's `live.ended` message now records the real end time itself.

### 2027-01-01 — New Year greeting carries the theme of the year
- The app's 1 January greeting now reads "The Year of the Spirit" for 2027. Each year's theme is one line in `YEAR_THEMES` (`src/lib/celebrations.ts`); a year without one shows the usual "Happy New Year!".

### 2026-12-31 — Shared chat: deleting on Seraphmedia, and quicker sending
- A message deleted on Seraphmedia stayed here when it was the first or only one in their list. `src/lib/chatGone.ts` now compares with everything since the broadcast started, for the server and the pages alike. Usually gone within 15 seconds; up to 3 minutes for one of ours with nothing newer after it.
- Every message sent here is now passed on at once. Before, it could wait until the page had noticed we were on air.

### 2026-12-31 — One live chat with Seraphmedia
- While we're on air, people on our Live page and on Seraphmedia see each other's messages. Our database stays the chat shown here, so reactions, hiding and the admin page work on messages from Seraphmedia too.
- `src/lib/chatBridge.ts`, run by `POST /api/chat-bridge` when someone sends and when a page sees a message we don't have. Pages look at Seraphmedia's public chat every 6 s (only on air, only while the page is in view), so our own server runs only when there is something to copy.
- Not carried to Seraphmedia: edits, reactions and **Hide** (they have no way to do it). A message deleted by the host on Seraphmedia is hidden here within seconds.
- Needs `SERAPHMEDIA_CHAT_KEY`; without it, their messages still show here but ours don't go there. SQL: `setup/supabase-chat-seraphmedia.sql` (adds `sm_id`).

### 2026-12-31 — Go live from the admin, and instant live alerts
- New **Admin → Go live** (`/Jay-of-clay-09/go-live/`, section `live`): type a title, press Go live, then Start inside Seraphmedia's studio, which opens on the page. **Stop the broadcast** ends it for everyone, wherever it was started. `POST /api/broadcast.json` talks to Seraphmedia with `SERAPHMEDIA_CONTROL_KEY`; the key never reaches the browser. Until the key is in Vercel the page says so.
- Only that page may use the microphone (`Permissions-Policy` in `vercel.json`); it stays off everywhere else. (Changed 2027-01-01.)
- The "we're live" alert now goes out when Seraphmedia's `live.started` message arrives, not at the next 2-minute check. The check stays as the backup (Seraphmedia sends each message once) and for YouTube. Both use the same `notify_log` key, and the claim is now a plain insert, so they can't both send.
- Fixed: a `live.started` title was written on the stream before it when that one was under 12 hours old.

### 2026-12-29 — Discussion guides: the team decides on recordings that may not be messages
- New section **Is it a message?** in Admin → Discussion guides, with Listen, **Yes, make a guide** and **No, leave it out**. The admin home card shows how many are waiting. No guide is made until someone says yes.
- What goes there (`why_not()` in `scripts/transcribe_audio.py`): over 3 hours 20 minutes, under 10 minutes, unit presentations, titles that are only a date or a preacher's name, and song-like titles of 20 minutes or more. Prayer meetings and shorter songs are still left out without asking.
- The length limit is now 3 hours 20 minutes (it was 4 hours for part of the day). Over 4 hours the AI can't take a recording even with a yes; it has to be split first.
- SQL, run once after the merge: `setup/guides-unsure-2026-12-29.sql`.

### 2026-12-29 — Discussion guides: newest messages first, and longer recordings
- **Order** (`todo()`): new uploads and messages the team asked for, then everything else with the newest message first, whether it needs writing, rating or correcting. A new message that had an error no longer drops behind the old ones.
- **Length**: recordings up to 4 hours get a guide; the limit was 2½ hours, so "Gratitude" (2 h 35 min) was passed over on 29 Dec. Gemini's free tier takes only so much audio a minute, so anything over 2 hours is played to it faster (`speed()`, ffmpeg), and the notes on those give no times.
- Recordings already set aside as too long stay under Not published until someone asks for them.

### 2026-12-29 — One discussion guides card in the admin
- "Sermon discussions" and "Discussion guides" are one card, **Discussion guides**, which shows how many guides are published. The old Sermon discussions tool, for sermons on YouTube or with a transcript, opens from a link at the top of that page; its address is unchanged.

### 2026-12-29 — Discussion guides: corrections come first
- Guides with notes to act on are now corrected before drafts that have no rating yet (`todo()`). They were waiting behind about 80 drafts, although the notes already said what was missing.

### 2026-12-29 — Discussion guides: single messages too
- The job now takes every message from January 2025, single messages and Bible studies included. Left out: prayer meetings, prayer hours, travelling prayers, NMNM, unit presentations and recordings titled only with a date, unless the title also names a special service (`in_rule()`). It no longer needs to work out which messages form a series.
- SQL, run once: `setup/guides-single-messages-2026-12-29.sql` brings back the 36 single messages that had been set aside.

### 2026-12-29 — Discussion guides: fuller guides, and the AI corrects its own
- Longer messages get more points: 3-5 up to 45 minutes, 5-7 up to 90, 6-9 beyond (`writing_prompt()`). It used to be 3-5 for every message, so whole sections of a two-hour message were left out. Scriptures: only the verses read; just the chapter if only that was named.
- A guide rated 92 or less is corrected once from the checker's notes, listening again, then rated again (`correct()`). It waits for the team only if it is still not above 92. Guides the team saved are never touched. The list says "the AI will correct it" or "corrected by the AI".
- Sound: how clearly the AI heard the recording lowers the rating only below 80% (`HEARD_ENOUGH`), because its estimate of 85-92% was holding back guides with no other fault. Guides held only by that are rated again: `setup/guides-sound-rule-2026-12-29.sql`.
- A corrected guide takes two more Gemini requests. SQL: `setup/supabase-guide-corrections.sql`.

### 2026-12-29 — Discussion guides: more free Gemini models, so the queue clears faster
- `scripts/transcribe_audio.py` now shares the work between eight full Gemini models instead of three. Each has its own free daily allowance (about 20 requests), on the same key. The five new ones were tried on a real message and each caught a false point planted in its guide.
- A busy model is passed over at once and asked again only after the others; the old quick retries appeared to use up the allowance. Up to 12 messages a run instead of 3.
- Tried and not used: the "lite" models (about 500 free requests a day). They write a guide in under a minute, but named scriptures the preacher didn't use, and as checkers they rejected scriptures he did.

### 2026-12-29 — People can edit their live chat messages for 15 minutes
- On `/live/`, your own message shows **Edit** for 15 minutes after you send it. An edited message says "(edited)" for everyone, on the chat admin page too. The original words are not kept.
- The database enforces it: `chat_edit()` checks the 15 minutes on its own clock, that the media team hasn't hidden the message, and a secret key kept in the sender's browser (`ds-chat-key`). The message stores only the key's hash (`edit_hash`); the `device` id is visible to everyone, so it must not be used to prove who sent a message. Editing therefore works only in the browser that sent the message.
- SQL: `setup/supabase-chat-edit.sql` (applied to the live project 2026-12-29).

### 2026-12-29 — Discussion guides: which messages, a rating, automatic publishing, no manual retries
- **Rule** (`in_rule()` in `scripts/transcribe_audio.py`): from January 2025, special services and series only. Special services go by words in the title (`SPECIAL`), series by "Pt/Part 3" or by sharing the same opening name with another message; weekly prayer meetings and Bible studies are left out. Others are listed under Not published ("Not a special service or series") and can still be asked for there or in the audio library.
- **Rating**: after writing, Gemini listens again, with another model where possible, and says for every summary paragraph, highlight and scripture whether it was really preached. `rate()` works out certainty and cleanliness; the rating is the lower one. Above 92 it is published by itself; 92 or less waits under To check with notes. One point not found in the recording, or a major concern, keeps certainty at 85 or below. A guide the team saved as unpublished or moved back (`held`) is never published by the job.
- **No manual retries**: the 404s came from the last fallback, gemini-2.5-flash, which Google closed to new users; it hid the real reason (free daily allowance used up) and the message was marked failed for good. That model is gone, a used-up allowance now stops the run until it resets (9 AM Lagos), other errors are tried again the next day, and Failed is only for messages that failed 5 times. New **Waiting for the AI** tab.
- Each guide now takes two Gemini requests (write, check).
- SQL: `setup/supabase-guide-ratings.sql` (columns; visitors can no longer read notes and errors through the API), then once `setup/guides-new-rule-2026-12-29.sql` (sorts the existing list, empties Failed). Tests: `python -m unittest scripts/test_transcribe_audio.py`.

### 2026-12-29 — Plain launch screen on zoomed-out phones
- Chrome on Android with a smaller page zoom kept the normal manifest, so the app still opened with the logo. `Base.astro` now works out the real screen density, and there are five Android manifests (200, 250, 312, 390 and 495) with room for zoom.

### 2026-12-29 — The app opens without the still picture
- The phone's own launch screen (which a website can't animate) is now plain dark `#141218`, so the first picture is the animation, which starts from the rising sun again (`public/app-opening-2.svg`).
- **Android (Chrome):** `/manifest-android-<size>.webmanifest` (`src/pages/manifest-android-[size].webmanifest.ts`) offer the logo at the size Chrome uses for the home screen icon and a plain picture for the launch screen. `Base.astro` picks one by screen density, only in Chrome on Android; every other browser keeps `manifest.webmanifest`. Edit the app's name, colours and shortcuts in `public/manifest.webmanifest`; the Android copies are made from it.
- **iPhone/iPad:** `Base.astro` adds a plain dark `apple-touch-startup-image` of the phone's exact screen size.
- Apps already on a phone need removing and adding again to pick this up at once (Android may also update by itself later).

### 2026-12-29 — Sleep timer in the audio library
- Moon button on the audio library's player: stop after 15, 30, 45 or 60 minutes, or at the end of this message; Off. The time left shows under the moon, the last 20 seconds fade out, and the listener's place is kept.
- `src/scripts/sleeptimer.ts` is one timer for the whole site, so it carries on in the bottom player (PlayDock) on other pages, which shows "🌙 29:41". It counts to a clock time and is also checked by the sound's own `timeupdate` events, because phones slow page timers down while the screen is locked. iPhones don't let a website change the volume, so there the sound stops without the fade.
- The bottom player now remembers the place in a sermon whenever it is paused or closed. Opening the audio library while it is paused shows that sermon in the library's player, instead of one bar on top of the other.

### 2026-12-28 — Filters on Admin → Discussion guides
- `/Jay-of-clay-09/transcripts/`: search, preacher, type (messages or prayer meetings), date (a year, or from/to), order, and on Failed and Not published the reason. They work inside the tab you are on, stay on while you check and publish, and each choice shows how many guides it would list.
- Failed guides start with the reason in plain words; the technical error comes last. The wording comes from `reasonOf()` in the page, which reads the error saved by `scripts/transcribe_audio.py`: add a line there when that script saves a new kind of error.
- Preacher names are cleaned by `src/scripts/speakers.ts`, now shared with `/sermons/audio/`. When an upload has no preacher filled in, the admin filter reads the name from the title.

### 2026-12-28 — Audio library downloads run in the browser itself
- The Download button used to collect the whole file inside the page before saving it, so leaving the page stopped it. It now starts an ordinary browser download at once: it shows in the browser's downloads, can be paused, and carries on when you leave the page.
- How: `/api/audio/<id>?download=<name>` asks archive.org which of its servers holds the file and sends the browser to `/api/audio-file/…`, a rewrite in `vercel.json` (not a function, so no time limit) that passes the file through our own address. A direct archive.org link would play instead of saving. Only the church's own items (`dayspringsc-audio-…`) can be fetched this way.
- These downloads count towards Vercel's monthly data transfer (100 GB on the free plan). Listening still streams straight from archive.org and doesn't. If archive.org doesn't name a server, the download uses `archive.org/cors/…`, which is slow but always saves.

### 2026-12-27 — The app opens straight into the animation
- Phones show their own still picture until our page arrives (Android builds it from the manifest's icon, name and colour); a website can't animate that part. `AppSplash.astro` now starts from the same finished logo (`public/app-opening-1.svg`), which folds its leaves and opens them again, so the still picture comes alive instead of being replaced.
- The opening plays every time the app is opened from the home screen (`?source=app`). Before, a phone that restored the last session skipped it.
- `sw.js`: opening the app waits 2 s for the network (was 6 s) before using the saved page, saves the late answer for next time, and keeps the animation on the phone.

### 2026-12-27 — Dayspring loading animation on every page
- `src/components/PageLoader.astro` (in Base, so public, admin, account and student pages): the sun-and-leaves animation (`src/assets/dayspring-loader.svg`) on the page's own light or dark background.
- It adds no waiting time. Opening a page: shown until the page and the pictures on its first screen have arrived, 2.5 s at most. Moving to another page: shown only when the next page takes longer than 0.3 s.
- It sits under the bottom player and touches no audio or video, so a live service keeps playing. Visitors who ask for reduced motion see the finished logo, still.
- The installed app's opening screen (`AppSplash.astro`) plays the same animation in place of the still logo. The church name, tagline and special-day greetings are unchanged.
- The two printable QR posters don't use Base and have no animation. To change the picture, replace the SVG and its `-still` copy (keep it small: it is about 12 KB compressed).

### 2026-12-27 — Second contact email
- **info@dayspringsc.org** is shown beside the church Gmail on the Contact page, the footer, the church map block and in the details for Google. Editable in Admin → Site settings → Contact → Second email.

### 2026-12-27 — Returning to the Live page no longer restarts the service
- **Live video:** new `src/scripts/livevideo.ts` keeps the live YouTube player outside `<body>` and lays it over the Live page's screen or the corner player. A browser reloads an iframe that is moved, so the video used to restart (muted) on "Open", with the corner copy still playing. It now carries on with its sound, and page changes no longer interrupt it. Don't put the live iframe inside the page.
- **Live audio:** when the broadcast was on our second Seraphmedia channel, returning reconnected the sound, because the page started from the default channel. It now keeps the channel already playing.
- **Older browsers** (no view transitions): `ClientRouter` uses `fallback="swap"`. With `"none"` the router never started there, so nothing inside `onPage()` ran (the Live page stayed on "Checking…").
- **Audio library:** opening it from the menu while the bottom player carries a sermon now shows that sermon's controls.

### 2026-12-27 — User experience fixes across the site
- **Contact page rebuilt** at `/contact/` in the current design (`src/pages/contact.astro`). Messages still go through the same Formspree form as before. The last pages of the old website (contact, thank-you, `Sermons/Messages.html`, `GOP.2026.html`) are deleted and their addresses redirect to the matching new pages.
- **Live messages:** when only the audio is live, the homepage says "We're live now" with a Listen button. The Live page says "Service in progress" once a service has started, and its "Watch live" card grows with its content instead of being cut off on phones.
- **Forms:** a missed answer on `/vision-2030/report/` shows its message under that box, outlined in red, and the page moves there. Plan your visit checks that the phone number has 10 to 15 digits (`src/scripts/phone.ts`).
- **My account** (signed out) has a Sign in button that comes back to the page. Accounts with two-step sign-in are asked for their code there.
- **Reading and tapping:** new colour `--orange-text` / `tw:text-orange-text` for orange words on light backgrounds (`--orange` is only 2.9:1 on white; keep it for buttons and dark backgrounds). Text on phones is at least 12px: write small sizes as `tw:text-[max(12px,0.75rem)]`. Footer phone numbers, the menu arrows and the Today pill's close button are larger. The Today pill is hidden on the homepage and on pages with boxes to fill.
- **Special Events:** an event on separate dates shows them all ("Jun 12 & Oct 1"), and past events are two across on phones. The homepage and Sermons page now show the same date for a sermon.

### 2026-12-27 — Vision 2030 progress shows only at milestones
- The goal cards on `/vision-2030/` no longer show the running count ("10 so far · 9,990 to go"). A card shows its progress bar and "100 reached" only once the goal reaches a milestone, and keeps that number until the next one. The exact totals stay in Admin → Vision 2030.
- The milestones are the `milestones` list of each goal in `src/data/vision.ts`; Admin → Vision 2030 lists them beside each goal.

### 2026-12-27 — Souls-won report is easy to find
- `/vision-2030/report/` is now linked from the phone shortcuts on the homepage ("Souls won"), the top menu (About Us) and the phone menu ("Report souls won"), and the homepage Vision 2030 band. On the Vision 2030 page, the "Go with us" card now says "Report souls won".
- Printable QR poster at `/vision-2030/report/qr/` (opens the short link `/souls`), linked from Admin → Vision 2030 → Souls won.
- New phone menu icon `soul` (Admin → Menu). A menu saved in Admin → Menu replaces the built-in one, so new built-in links must be added there too.

### 2026-12-27 — Split replays are named Part 1, Part 2
- When a live stream drops and comes back within about 20 minutes, its replays are named “… (Part 1)”, “… (Part 2)” and so on as each new piece arrives (`src/lib/replayParts.ts`, used by `importReplays`). Only replays with the same automatic name are joined, so two different services back to back keep their own names. The Telegram prompt for the new piece says when an earlier one was renamed.
- A name typed by the media team (website or Telegram ✏️ Rename) is never changed. `audio_messages.auto_title` keeps the name the site chose, so the next piece still gets its number after a rename (`setup/supabase-replay-parts.sql`, applied).
- Replays already on the site before this change are not renamed.

### 2026-12-27 — Souls-won report: partner and team phone numbers
- `/vision-2030/report/`: optional phone number next to the partner's name and each team member's name.
- Saved with the name in `vision_souls.companions` as "Name (phone)", so no new script is needed; tap-to-call in Admin → Vision 2030 → Souls won, and also in the CSV, the Follow-up note and the Telegram alert.

### 2026-12-27 — Souls-won report: partner and team names
- `/vision-2030/report/`: "With a partner" asks for the partner's name; "With a team" asks for a team name (optional) and the members' names (at least one, up to 30).
- Saved in `vision_souls.team_name` and `vision_souls.companions` (**run `setup/supabase-vision-companions.sql`**; until then reports still save, without the names in the table). Shown in Admin → Vision 2030 → Souls won (list, search, CSV), the Follow-up note and the Telegram alert.

### 2026-12-24 — Testimonies can be linked to a special programme
- /testimonies/ form: optional "Is it from a special programme?" dropdown, filled from the church calendar (last 4 months + next 2 weeks, newest first). Regular weekly services, NMNM and Prayer Hour are left out; "Reboot – Day 2/3…" collapse into one "Reboot". Hidden if the calendar can't be read.
- Saved in `testimonies.programme` (setup/supabase-testimony-programme.sql, applied); shown on the admin Testimonies list next to the category and in the Telegram alert.

### 2026-12-24 — Discussion guides instead of full transcripts
- `scripts/transcribe_audio.py`: Gemini now listens and writes a cluster discussion guide (no transcript): summary, highlights (point + detail), scriptures, conversation starter, highlight questions, additional questions, prayer prompt, closing prayer, topics. Stored in `audio_transcripts.guide` (jsonb; setup/supabase-discussion-guides.sql, applied). Music-only recordings come back as skipped. Output limit 8k tokens.
- New `components/sermons/DiscussionBody.astro` (the Elevation layout body), shared by `/sermon-discussions/[slug]` (video sermons) and `/sermons/message/[id]` (audio messages, now a discussion page with "Listen to the full message").
- `/sermon-discussions/` also lists published audio guides (🎧 Audio message cards), with search and filters by preacher, series and year.
- Admin page renamed **Discussion guides** with a field per section. Old transcript text cleared; real messages requeued.

### 2026-12-24 — Transcripts: "Don't publish" and a Not published tab
- Admin → Transcripts: "Don't publish" in the check window (status `skipped`, note "Not published (team decision)"); new **Not published** tab listing these and the songs the job skipped, with "Move back to check" (has a transcript) or "Transcribe anyway" (queues it).
- List rows: title and summary on the left (one line), buttons always on the right.

### 2026-12-24 — "📝 Transcribe" button in the audio library
- Media team (sermons access) sees per uploaded message: 📝 Transcribe / Queued / Review / Transcribed. Transcribe upserts a `pending` row (new insert policy, setup/supabase-transcripts-request.sql).
- `transcribe_audio.py` handles requested (`pending`) items first and never skips them as songs or for length; "ministration" added to the song words. Job now runs every hour.
- Children Ministration (#378) marked skipped (songs); "Lessons From The Christmas Story" (#379) and "Baptism" (#68) queued.

### 2026-12-24 — Transcription job: retries, fallback models, songs skipped
- `scripts/transcribe_audio.py`: on a busy Gemini (5xx) it waits and retries (30 s, 90 s), then tries the next model (`GEMINI_MODEL` → gemini-3.5-flash → gemini-2.5-flash; 404 also moves on). Items that failed with a 5xx are retried on the next run. The model actually used is saved.
- Songs (choir, hymn, rendition, special number, praise/worship session in the title) are marked `skipped` instead of being sent to Gemini.
- Workflows moved to actions/checkout@v5 and setup-python@v6 (Node 24; removes the Node 20 warning).

### 2026-12-24 — Bottom player hands the sound back on "Open"
- New `dsDock.release(kind)`: when you return to the live page (live audio) or the audio library (a sermon) while the bottom player is carrying that sound, the page takes the same playing `<audio>` element back, the bottom bar closes, and the page shows "Listening live" / the pause button instead of "tap to listen". No restart, no double sound.
- Audio library skips reloading the source when the handed-back sermon is the one in `?a=`.

### 2026-12-24 — Special-service replays are never cleared out
- `replayRetention` (src/lib/replays.ts) now checks each replay due for its warning or removal against the church calendar (`calendarEventAt`, start = posted_at − duration). If it was a timed calendar event that is not a regular weekly service, NMNM or Prayer Hour, it is marked `keep` and kept for good: no Telegram warning and no removal.
- `plannedService` reuses `calendarEventAt`.
- `audio_transcripts` table applied in Supabase (setup/supabase-transcripts.sql).

### 2026-12-24 — Option 2, Part 2: smooth navigation on every public page
- `Base.astro` now turns the router on for all pages except `NOT_SMOOTH` (staff admin `/Jay-of-clay-09/`, `/account/`, `/learn/portal/`, `/offline/`), which still load normally; going to them from a smooth page does a full load.
- Converted to `onPage`: plan-a-visit, announcements, calendar (document click / hashchange / media-query listeners via `ctx.on`, `replaceState(history.state…)`), power-for-exploit, children's church, Vision 2030 (+ report; 30s status timer via `ctx.every`), events (+ event page), testimonies, certificate verify, NMNM, Pastor's Desk list, sermons list and sermon page (body scroll unlocked on leave), welcome, and the ClassSignup / DecisionCard / ChurchMap / Pledge components.
- Tested: smooth navigation through 20 public pages with no reload or errors, calendar handlers not doubled after repeat visits, admin page full-loads, Back works.

### 2026-12-24 — Option 2, Part 1b: home, live page and audio library are smooth
- `SMOOTH_PATHS` now also covers `/`, `/live/`, `/sermons/audio/`.
- Live page, audio library, live chat (`joinChat().leave()`), praying counter, respond forms, home sections (hero, watch live, vision band, coming up, forms), bank-account copy, notify buttons, more-sermons, video facade: all run inside `onPage` and stop their timers / live connections / animation when the page is left. `fillAdminLinks` re-runs on `astro:page-load`; `history.replaceState` keeps the router state.
- PlayDock rewritten with an API (`dsDock.adopt / video / stop / current`): on smooth navigation the live page and the audio library hand over their own `<audio>` element, so live audio and sermons continue with no gap; live video moves to the corner player; starting a player on the live page or library makes the dock step aside; the dock owns the lock-screen buttons. Ordinary page loads still use the sessionStorage hand-off.
- Tested: repeated navigation between all smooth pages (no duplicate timers: one live check per minute), Back button, live audio and sermon continuing across pages with the same element and uninterrupted time.

### 2026-12-24 — Option 2 (smooth navigation), Part 1a
- Astro `<ClientRouter />` switched on page by page via `SMOOTH_PATHS` in `src/layouts/Base.astro` (now: Daily Devotional, Past devotionals, sermon message pages). Other pages load normally; links from a smooth page to them do a normal full load.
- `src/scripts/page.ts` `onPage(guard, fn)`: runs page code on every (smooth) page load and undoes its timers/listeners/connections when the page is left (`ctx.every/later/on/add`); on normal pages it just runs once. Rule for future code: page scripts go inside `onPage`, and never `history.replaceState(null, …)` (use `history.state`).
- Converted: Header (menu, dropdowns, LIVE badge, theme), Today bar, reveal-on-scroll, search-autofill guard, password eye, install button, devotional + archive pages. Theme re-applied after each swap. `watchOnAir()` now returns a stop function.
- PlayDock and the install prompt use `transition:persist`, so on smooth pages audio carries on with no gap.

### 2026-12-24 — live audio keeps going in the background
- Live audio (on `/live/` and in the PlayDock): a 20-second stall watchdog reconnects a stream that freezes without an error; up to 200 quiet retries while the app is in the background; reconnect on error/ended in the dock too; lock-screen play/pause buttons wired. YouTube video still pauses in the background (YouTube’s rule on phones).

### 2026-12-24 — keep playing across the site (Option 1)
- `src/components/PlayDock.astro` (in Base): when you leave `/live/` or the audio library while something plays, the next page carries on: live audio or the sermon (from where it was) in a bar at the bottom, live video as a small floating player (muted start, “Sound on”). Phones that block sound after a page change get “▶ Tap to keep listening”. Hand-off via sessionStorage `ds-dock`, saved on `pagehide` by the live page, the audio library and the dock itself; expires after 3 h; ✕ stops it.
- Next: Option 2 (Astro client-side navigation) in parts, public pages first.

### 2026-12-24 — rename live replays (website and Telegram)
- Audio library (signed in with Sermons & audio): “✏️ Rename” on every message, including live replays.
- Telegram: new-replay and new-audio prompts have “✏️ Rename it first” (`rn:` callback). The bot asks for the name as a reply, renames it on the website, then offers 📣 Announce with the new name. For anyone with the “New audio & live replays” alert.

### 2026-12-23 — sermon transcripts (uploaded messages only)
- `.github/workflows/transcribe-audio.yml` + `scripts/transcribe_audio.py`: every 2 hours, up to 3 uploaded messages (bot / admin upload, never live replays, not hidden, ≤150 min) are sent to Gemini (`GEMINI_API_KEY` GitHub secret, optional `GEMINI_MODEL` variable) for transcript + summary + key points + scriptures + topics, saved to `audio_transcripts` as “ready”.
- Admin → 📄 Transcripts (`/Jay-of-clay-09/transcripts/`, Sermons & audio access): check, edit, publish, or transcribe again.
- Published: `/sermons/message/<id>/` (server-rendered, for Google) and a 📄 “Read” button in the audio library; summary/topics/scriptures feed library search.
- SQL: `setup/supabase-transcripts.sql`.

### 2026-12-23 — audio library buttons when off air
- `/live/` Off-air card: “🎧 Audio library” and “Live replays” buttons (hidden while on air).

### 2026-12-23 — live page follows the church calendar
- `/live/` offline panel: a multi-day programme on the church calendar today shows “On now: Reboot - 7 Days, 7 Hours · day 1 · until Thu 31 Dec”; a timed calendar event before the next weekly service becomes “Next:” with its own countdown. Calendar read every 30 min; fixed the countdown timer stacking on each check.

### 2026-12-23 — Seraphmedia webhooks working
- First messages received (live.ended, replay.ready) with the broadcast title, so replays and attendance now carry the real name. Format documented in `src/pages/api/seraphmedia.ts`.
- live.ended: Seraphmedia’s exact `peak_listeners` raises our sampled peak (and an automatic Attendance record). replay.ready: replay is imported straight away. Duplicate deliveries ignored. Only Seraphmedia’s own headers are stored now (Vercel’s internal headers were stripped from the 2 saved rows).

### 2026-12-23 — Seraphmedia webhook receiver
- `POST /api/seraphmedia?k=<SERAPHMEDIA_WEBHOOK_KEY>` saves every Seraphmedia webhook (goes live / ends / replay ready) to `seraph_webhooks`, and copies any broadcast title onto the current `live_peaks` row so replays and attendance use the real name. Format not published by Seraphmedia yet, so nothing else depends on it. SQL: `setup/supabase-seraph-webhooks.sql` (applied).

### 2026-12-23 — live alerts name the service
- `audioMessage(streamTitle)` (`src/lib/notify.ts`): the audio “we’re live” alert (push and Telegram) is titled with the Seraphmedia broadcast title if there is one, else the church-calendar event / weekly service on now (`plannedService`), e.g. “🎙️ Prayer Meeting is live”. NMNM mornings unchanged.

### 2026-12-23 — Seraphmedia channel added
- Channel key `dayspring-seraphic-church` added to `site.seraph.keys` (stream `https://live.seraphmedia.com.ng/dayspring-seraphic-church`, replays feed `…/api/v1/live/dayspring-seraphic-church/replays.rss`). The main page key `p-2a039723e4` stays.

### 2026-12-23 — several Seraphmedia stream keys (main page + channel)
- `site.seraph.keys` (plus optional Vercel `SERAPHMEDIA_KEYS`, comma-separated) lists every key we broadcast on. `seraphLive()` checks all of them: live alerts, the On-air card, listener counts / online attendance (summed if two are live) and the `/live/` player (plays whichever key is on air; “Open in Seraphmedia” follows it). `importReplays()` reads every key’s replays feed.

### 2026-12-23 — online attendance counts listeners and watchers only
- Website number now = devices watching the live video on `/live/` with it playing and sound on (YouTube player events via `enablejsapi`, `window.dsWatching`). Visitors who only have the page open (or the muted autoplay) no longer count. Audio listeners stay counted by Seraphmedia.
- Past peaks recorded the old way (page visitors) were corrected to the Seraphmedia number.

### 2026-12-23 — online count confirmed
- Seraphmedia confirmed their listener count includes people playing the stream on our website. Online = Seraphmedia listeners + live-page visitors who are NOT playing the audio (they never ping while playing), so nobody is counted twice. Wording updated in Attendance and in the automatic record note.

### 2026-12-23 — online attendance files itself
- `fileOnlineAttendance()` (`src/lib/livepeak.ts`, run by `/api/notify.json`): 30 min after a stream ends, its peak goes into Attendance (Laibuga House) as the Online number for the matching service: weekly service by day/time, else the church-calendar event or the stream title as a special service. Existing record: only an empty Online box is filled; none yet: a record is started (in-person 0, note says so) for Protocol to complete. `live_peaks.filed` / `attendance_id` (added live) mark each stream as done.

### 2026-12-22 — replay titles from the church calendar; who gets audio prompts
- `importReplays`: if Seraphmedia gave no broadcast title, the replay is named after what was on the church calendar when the stream started (stream start = feed time − duration), else the weekly service (Prayer Meeting / Bible Study / Victory Service), e.g. “Prayer Meeting — 22 December 2026”. Replay #381 renamed to match.
- New Team & access alert “New audio & live replays” (in the Media quick pick; owners get it unless muted). `audioTeamChats()` = `TELEGRAM_ADMIN_IDS` + those people; they receive the new-replay / 45-day prompts and may tap Announce / Keep.

### 2026-12-22 — sign-in fixes after a lock-out; show-password eye
- `signin_locked()` (applied live, and in `setup/supabase-signin-security.sql`): wrong passwords from before a password-reset / sign-in link no longer keep the account locked (uses `auth.users.last_sign_in_at` as well as the last website sign-in).
- `myAccess()` (`src/scripts/access.ts`): someone signed in from a reset link who has two-step on is now asked for the 6-digit code, instead of being told “This account is not on the church team”. Admin home explains locked / code-needed cases properly.
- Lock message now points to “Forgot password?” to get in straight away.
- `src/scripts/pwtoggle.ts` (in Base, styles in `global.css`): eye button to show/hide every password box on the site, including ones in dialogs.

### 2026-12-22 — new-access notice for people who already had an account
- Adding someone who already has a Dayspring sign-in (e.g. a student) without typing a password now sends them a “You now have access” message by email and Telegram (`sendAccessNotice` in `src/lib/welcome.ts`), with no password link. Before, nothing was sent for existing accounts.

### 2026-12-22 — Media quick pick trimmed
- Team & access “Media” quick pick no longer ticks Testimonies, Daily Devotional or Announcements (or the testimony alert). Daily Devotional now has its 📖 icon in the list.

### 2026-12-22 — clearer sign-in message for existing accounts
- Team & access: when the person already had a Dayspring account (e.g. student portal) and no new password was set, the message now explains to use that password, or tap “Forgot password?”, instead of “(your usual password)”.

### 2026-12-22 — sign-in log tucked away
- Team & access: the sign-in log is now a closed “🔒 Security · sign-in log” bar at the bottom. Closed, it only shows a 7-day count (sign-ins, failed attempts, lock-outs); the table is fetched only when an owner opens it and cleared when closed. Hidden entirely for anyone the database refuses.

### 2026-12-22 — app celebration greetings; Technical and Logistics merged
- `src/lib/celebrations.ts`: 18 special days (New Year, Palm Sunday, Good Friday, Easter, Easter Monday, Mothering Sunday, Pentecost, Children’s Day, Democracy Day, Father’s Day, Independence Day, Christmas Eve, Christmas, Boxing Day, Crossover Night; plus C&S founding, church anniversary and Pastor’s birthday/appreciation matched from that day’s church-calendar events). Moving feasts computed from Easter (Anonymous Gregorian).
- `AppSplash.astro`: on those days the app opening shows a themed greeting, KJV verse, confetti and “Enter the app” (7 s). Test any day with `/?splash=1&celebrate-date=YYYY-MM-DD`.
- Site settings → 🎉 App celebrations: on/off per day (`celebrations` in `src/data/site.ts`).
- Units: “Technical” and “Logistics” merged into “Technical and Logistics” (`src/data/admin.ts`, `supabase-finance.sql`; live DB: Technical renamed, Logistics deactivated; it had no records).

### 2026-12-22 — app opening screen, "Dayspring SC" name
- `src/components/AppSplash.astro` (in Base): inside the installed app only, once per launch, the logo then “Dayspring Seraphic Church | Heralds of the New Dawn” animate in and fade (about 2.3 s, tap to skip; stacked on narrow phones).
- App name under the home-screen icon is now “Dayspring SC” (`short_name` in the manifest, `apple-mobile-web-app-title`).

### 2026-12-22 — live sound meter on the On-air card
- `/live/`: the 36 bars are now driven by script (`meter` in `src/pages/live/index.astro`). On a computer, while listening, they follow the real stream through a Web Audio analyser (log-spaced 80 Hz–8 kHz, quick rise, slow fall). The stream is requested with `crossorigin` for this; if Seraphmedia refuses (no CORS) the player retries without it, remembers that (`ds-meter-cors`), and the bars fall back.
- Phones, visitors not listening, reduced-motion: a speech-like simulated pattern. Phones never use the analyser because it can stop playback when the screen locks.

### 2026-12-22 — live chat moves under the audio player
- `/live/`: on phones and narrow windows (≤1001px), while audio is live the chat moves from the bottom of the page to just under the Listen live card (`placeChat()` in `src/pages/live/index.astro`), and back when audio ends or the window widens. Wide screens keep the chat in the right-hand column.

### 2026-12-22 — installable app (PWA)
- `public/manifest.webmanifest`: opens on the homepage, shortcuts (Listen live, Today’s devotional, Audio messages, Give), separate maskable icon.
- `public/sw.js` (v2): offline support. Pages network-first with a 6 s fallback to the saved copy, else `/offline/`; `/_astro/` files and images cache-first; Supabase `devotionals` requests saved for offline reading. Never caches admin, `/api/`, `/account/`, student portal, audio/video ranges or non-GET. Keeps the existing live notifications.
- `src/components/InstallApp.astro` (in Base): registers the service worker on every page; Android/desktop Chrome install button (from the 2nd visit, “not now” = 14 days); iPhone step-by-step Share → Add to Home Screen; footer link “📲 Install the Dayspring app”. Hidden inside the installed app.
- iOS meta tags; `vercel.json`: `sw.js` no-cache, manifest content type.

### 2026-12-22 — "My account" easier to find
- Admin home: link renamed “👤 My account — password & two-step sign-in”, plus a nudge with a link to `/account/#two-step` for anyone who hasn’t turned on two-step. `/account/` titled “My account” with a jump link to two-step.
- Note: Supabase “leaked password protection” is Pro-plan only, so it isn’t available on this (free) project.

### 2026-12-22 — security sweep: database
- Ran `security-check.sql` and the Supabase security advisor on the live project. No tables without RLS, no open write policies, `has_access` includes `staff_gate()`.
- Applied `setup/security-fixes-2026-12-22.sql` (search_path on `lagos_today`, `chat_cutoff_after` no longer callable by visitors).
- Kept by design: `public_testimonies` view (SECURITY DEFINER on purpose so visitors see only approved testimonies without name/phone columns); public buckets `site-media` (site images) and `audio-uploads` (sermon staging until copied to archive.org).
- Outstanding (dashboard): turn on Leaked Password Protection; set email OTP expiry to 3600 s or less. All 3 active staff accounts, including both owners, have no two-step yet.

### 2026-12-22 — security sweep
- Removed `public/legacy-home.html` (old homepage copy that shipped a Google/YouTube API key to the browser). Key still needs restricting or deleting in Google Cloud.
- `setup/supabase-office-alerts.sql`: `has_access` now keeps `staff_gate()` so re-running it can’t switch off the two-step/lock check.
- Astro updated to 7.5.3 (within range). Remaining `npm audit` items are build-time only (tar in the Vercel adapter, svgo, path-to-regexp); the suggested fixes are downgrades, so left as is.
- New read-only `setup/security-check.sql` to list tables without RLS, open write policies, public buckets, the two-step check and staff without two-step.

### 2026-12-22 — two live chat clear times
- Site settings → Live chat: “Clears for everyone” (`clear_after`) and “Clears for the media team” (`team_clear_after`), minutes after the stream ends, 5–10080. Public page asks `chat_view_cutoff()`, which picks the team time for people with `live` access. Chat admin page unchanged (everything).
- SQL: `setup/supabase-chat-team-clear.sql` (replaces `chat_cutoff`; supersedes `supabase-chat-clear-setting.sql`).

### 2026-12-22 — Past devotionals archive
- New `/learn/devotional/archive/`: every published devotional older than the 3 shown on `/learn/devotional/`, grouped by month, searchable by title/scripture/date; opens one in full with its responses read-only (`?day=YYYY-MM-DD`, shareable). Linked from the devotional page and the Learn menu.
- SQL: `setup/supabase-devotionals-archive.sql` (read policies now allow any published day up to today; posting is still limited to the newest 3 days by `devotional_comment`).

### 2026-12-22 — live chat clears for the media team too; monthly prayer name
- Public live chat now applies `chat_cutoff()` for everyone. Signed-in media team (who can read all messages) were still seeing Sunday’s chat days later on /live/. The chat admin page still shows everything.
- Announcements: the monthly first-Saturday programme keeps the name “Monthly Travailing Prayer”.

### 2026-12-22 — Daily Devotional has its own access
- New section `devotionals` ("Daily Devotional", listed right after Pastor’s Desk in Team & access; included in the Pastor’s Office, Media and Admin quick picks). The editor and the database policies now check it instead of `pastors_desk`.
- SQL: `setup/supabase-devotionals-access.sql` (also gives it to everyone who already had Pastor’s Desk).

### 2026-12-22 — Travailing Prayer renamed NMNM (New Morning New Mercy)
- All site text, admin labels, Telegram alerts, calendar file and audio titles now say NMNM (New Morning New Mercy). Page moved to `/live/nmnm/`; `/live/travailing-prayer/` redirects there and `/ics/travailing-prayer.ics` still works.
- The bot still recognises old "Travailing" posts, and now also "NMNM" / "New Morning New Mercy" for excerpts and recordings.
- SQL: `setup/rename-nmnm.sql` renames the saved setting and existing audio titles.

### 2026-12-22 — Daily Devotional
- New public page `/learn/devotional/` (first under Learn, plus a banner on /learn/): shows today’s devotional and the 2 days before (Lagos time), loaded live from Supabase (no rebuild). Memory verse, reading link, prayer, action point, WhatsApp share.
- Responses (name + text, no sign-in, via `devotional_comment` RPC with flood check) and 12 emoji reactions per response (`devotional_react`, one of each per device).
- Admin `/Jay-of-clay-09/devotionals/` (Pastor’s Desk access): schedule by date, coverage alert for the next 14 days with one-tap gap filling, Upcoming/Showing/Past filters, live preview, bulk add (paste many with `Date:` … `---`), responses tab to hide/delete.
- SQL: `setup/supabase-devotionals.sql` (adds 3 SAMPLE placeholders).

### 2026-12-21 — held announcements + listen/download counts
- Telegram "📣 Yes, announce it" on a big audio (over 20 MB, not yet copied to archive.org) now waits: the cron (`releaseHeldAnnouncements` in `src/lib/announce.ts`, run from `/api/notify.json`) posts to the channel the moment it is playable and tells the admin in the bot chat.
- Audio library counts plays (once per message per visit) and downloads via the `audio_count` RPC. Media team always sees counts; Site settings → Audio library → "Show listen and download counts to visitors" (off by default).
- SQL: `setup/supabase-audio-stats.sql`.

### 2026-12-20 — archive job fixes
- `scripts/archive_audio.py`: fixed a crash on every file (`None >= 300` when archive.org replies without a status); longer upload timeout (big files); stops the run when archive.org says “reduce your request rate” and pauses 8 s between files; sends a browser User-Agent/Referer when fetching Seraphmedia replays (they returned 403).

### 2026-12-20 — audio library speaker filter cleaned up
- `speakerOf()` in `src/pages/sermons/audio.astro`: drops session details (“PASTOR SAM MAKANJU-PLENARY SESSION 1” → Pastor Sam Makanju), title-cases shouty names, merges known people (`ALIASES`: Pastor Sam Makanju, Pastor Mrs Tife Makanju, Sis Aduragbemi, Pastor Ajose Odukoya), and puts anything that isn't a person (programmes, the church account, empty) under **Others**, listed last. Sorted by surname/first name, ignoring titles. Add a line to `ALIASES` to merge more spellings.

### 2026-12-20 — last admin pages moved behind the admin address
- Moved the five admin pages that still lived at public addresses: `/live/admin/` → `/Jay-of-clay-09/live-chat/`, `/live/prayer-points/` → `/Jay-of-clay-09/prayer-points/`, `/sermon-discussions/admin/` → `/Jay-of-clay-09/sermon-discussions/`, `/pastors-desk/admin/` → `/Jay-of-clay-09/pastors-desk/`, `/testimonies/admin/` → `/Jay-of-clay-09/testimonies/`. All links, Telegram alerts and the admin home tiles updated; the old addresses now 404 (no redirect, so they don't reveal the new one). Sitemap filter simplified.

### 2026-12-20 — live chat clear time in Site settings
- Admin → Site settings → **Live chat**: minutes after a stream ends before the chat clears for members (built-in 30, allowed 5–720). Saved as `site_settings.live_chat.clear_after`; `chat_cutoff()` reads it (`setup/supabase-chat-clear-setting.sql`).

### 2026-12-20 — replays keep the Seraphmedia broadcast title
- While live, the broadcast title from Seraphmedia is saved on the stream's `live_peaks` row (`title`); a replay that arrives for that stream (started up to 8 h before / 45 min after the replay's date) takes that title first. Fallbacks: the feed's own title if it isn't the generic one, else *Sunday Service — date*.

### 2026-12-20 — /announce bot command
- Media team can DM the bot `/announce 12` to post the “New message on our website” announcement for #12, or `/announce` for the latest live replay.

### 2026-12-20 — replays point to our site, not Seraphmedia
- Live replays no longer copy Seraphmedia's description ("Listen on Seraphmedia: …") and get our own title (e.g. *Sunday Service — 20 December 2026*). Announcements drop any caption line that points elsewhere. `setup/fix-replay-captions.sql` tidies replays already added.

### 2026-12-20 — online attendance recorded automatically
- During each live stream, `/api/notify.json` records the peak online count per stream in `live_peaks`: Seraphmedia listeners (from its live-now list) + live-page visitors (`live_ping()` once a minute from the chat box, skipped while the Seraphmedia audio is playing on the page, since Seraphmedia already counts them). `src/lib/livepeak.ts`, `setup/supabase-live-peaks.sql`.
- Attendance → Record a service fills **Online** with that day's biggest stream peak (under Laibuga House only, so it isn't counted twice) and shows the breakdown; it can still be changed. YouTube viewers aren't included.
- Note: the cron-job.org call to `/api/notify.json` must run all day (every 2–5 min), not only during services — the 7 AM follow-up tasks, replay import and replay retention also run from it.

### 2026-12-20 — live replays kept 45 days
- Live replays leave the website after **45 days** unless kept. On day 40 the media team (`TELEGRAM_ADMIN_IDS`) gets a Telegram message with **📌 Keep it / 🗑️ Let it go** (`replayRetention()` in `src/lib/replays.ts`, run from `/api/notify.json`; `audio_messages.keep`, `warned_at`). The Internet Archive copy stays as a backup either way.

### 2026-12-20 — Live replays tab in the audio library
- `audio_messages.source` (`telegram` | `upload` | `replay`; `setup/supabase-audio-replays.sql`). The audio library has a **Live replays** tab; replays are left out of All / Messages / Prayer / Series.
- `src/lib/replays.ts` reads the Seraphmedia replays RSS on each `/api/notify.json` run, adds new replays (source `replay`, plays from Seraphmedia), and messages the media team on Telegram with **📣 Yes, announce it / Not now**. The archive job copies replays to Internet Archive (Seraphmedia keeps them 14 days). Webhooks (instant go-live / end / replay-ready) to follow once Seraphmedia's signing details are known.

### 2026-12-20 — twelve reactions, medium-dark skin tone
- Live chat reactions: 🙏🏾 ❤️ 🙌🏾 🔥 👏🏾 😂 👍🏾 😭 🎉 💯 🕊️ ✨ on one row (`setup/supabase-chat-reactions-12.sql` widens the allowed list and updates earlier reactions).

### 2026-12-20 — live chat reactions
- Anyone can react to a live-chat message (🙏 ❤️ 🙌 🔥 👏 😂; tap again to undo). Chips show counts; **who reacted** lists names; reactions by the media team are marked and show **✓ Seen by the media team** under the message. The chat admin page can react as *Dayspring Media*.
- `chat_reactions` table, written only through `chat_react()` (checks the message is visible in the current chat, decides “media team” itself, max 30 reactions a minute per device); updates spread via a realtime broadcast and are re-read from the database. `setup/supabase-chat-reactions.sql`.

### 2026-12-20 — no duplicate audio from the bot
- Sending the same audio to the bot again (same Telegram file) updates the one entry and replies “already on the website” — no second entry, no second announce prompt. A re-upload of the same recording as a new file (same length and size) is also caught and not added.

### 2026-12-20 — upload audio from the admin (ready for later)
- **Admin → Upload audio** (`/Jay-of-clay-09/audio-upload/`, Sermons section): pick a file (≤ 50 MB), title, speaker, date, note, and optionally announce on Telegram. The browser uploads straight to Supabase Storage bucket `audio-uploads` with a one-time signed link from `/api/admin/audio-upload` (so Vercel’s 4.5 MB limit doesn’t apply); the audio plays from there at once.
- The archive job (`scripts/archive_audio.py`, every 30 min) now also copies these uploads to Internet Archive, switches the link, and deletes the storage copy — so the free 1 GB stays near empty.
- Announcement code shared in `src/lib/announce.ts`. Needs `setup/supabase-audio-uploads.sql` (creates the bucket) before first use.

### 2026-12-20 — announce new audio on Telegram
- When the media team sends the bot an audio that isn’t already on the church channel (not forwarded from a `TELEGRAM_SOURCE_CHATS` chat), the bot saves it to the website as before and then asks **“📣 Yes, announce it / Not now”**. Yes posts “🎧 New message on our website — title, speaker, length — ▶️ Listen / download” to the channel, linking to `/sermons/audio/?a=<id>`. Goes to `TELEGRAM_ANNOUNCE_CHAT` if set, else the first source chat. The bot must be a channel admin with *Post messages*.

### 2026-12-18 — block a password reset you didn't ask for
- Reset messages (Telegram + email) now carry **“Didn’t ask for this? Block this reset link”** → `/account/not-me/` → `/api/auth/not-me`: uses up the one-time link, signs out any session it made, and sends a 🛑 security alert. The password is unchanged.
- Greeting uses the person's name (Bro/Sis + first name) instead of “Hello there”.

### 2026-12-16 — smaller deployments (Vercel storage)
- `.vercelignore` leaves ~245 MB of old, unused media out of each deployment (GOAP.2025 videos, audio/shilo5.mp3, gallery/, old banner/background PNGs, assets/content.mp4). Files stay in the repo; delete a line to bring one back. Each deployment goes from ~364 MB to ~117 MB (free plan: 10 GB deployment storage).

### 2026-12-15 — forms: pick “Also e-mail” from the team; one answer per email
- “Also e-mail” has an **Add someone from the team** search (names, units, emails from `team_directory`).
- “One answer per person” can **check by phone number or by email** (`settings.one_by`; the email key is stored as `e:<email>` in `form_responses.phone_key`, so the same unique index protects it).

### 2026-12-15 — drag to reorder form questions
- Admin → Forms editor: each question has a ⋮⋮ drag handle (mouse, touch — press briefly — and keyboard: Space then arrow keys) using `@dnd-kit`; the up/down arrows still work.

### 2026-12-15 — decision card on New life in Christ; welcome card fixes
- **/new-life/**: the response form is now the **Decision card** (the old paper evangelism card: name, phone, area, Male/Female, Visiting/Relocating/Resident, occupation, faith decision, prayer) — `src/components/DecisionCard.astro`, `/api/welcome` mode `decision`. Goes into Follow-up as source *evangelism*: accepted Jesus → new convert (*Saved at outreach* plan, new-convert carers); otherwise *Met at outreach*; Telegram alert. Works on a phone during outreach too. (The live page keeps its own response tabs.)
- Welcome card: tabs switch whole wrappers (no more empty “I’ve been here before”); the WhatsApp tick is replaced by a consent notice, so everyone can be messaged.

### 2026-12-15 — welcome card easy to find; check-in tab fix
- Homepage hero: “First time with us today? Fill our welcome card →”; also in About ▾ menu and the phone menu (defaults — if a saved Admin → Menu overrides them, add it there). Fixed the “I’ve been here before” tab showing nothing (a `tw:grid` class overrode `hidden`).

### 2026-12-15 — follow-up journeys (Phase 1) and the welcome card
- **/welcome/** (and a printable QR poster at **/welcome/qr/**): the first-timer card on the website (same questions as the Google Form + gender, branch, WhatsApp consent) and an **I've been here before** check-in by phone. Answers go straight into Follow-up (`/api/welcome`), a copy to the Google Sheet tab "Form · First Timers (website)", and the thank-you screen shows the welcome message with Save-our-WhatsApp / Telegram / website buttons. Linked from Plan your visit and Admin → Follow-up.
- **Journeys** (`src/lib/journeys.ts`): first timer, visitor, new convert, met at outreach, saved at outreach — planned calls and messages over 8 weeks (no Foundational Class invite). Messages greet people as Bro/Sis + first name; wording editable in Admin → Follow-up → Team & messages (`followup_config.templates`), with Site settings filling times, places and links.
- **Engine** (`src/lib/followup.ts`): assigns follow-up heads (new converts → new-convert carers), creates `followup_tasks`, and sends due tasks on Telegram each morning after 7 (via the existing cron-job.org call to `/api/notify.json`), with a WhatsApp button (message pre-typed when they consented) and outcome buttons handled in `/api/telegram` (callback_query). No answer → retry in 2 days (twice); not interested / wrong number stop the plan; prayer need alerts the prayer team; 4+ days late also goes to the heads. Monday report to whoever gets first-timer alerts. Google Form intake and evangelism reports start journeys too.
- **Helpers** (`followup_helpers`): name, phone, Telegram ID — follow up from Telegram without an admin login.
- Admin → Follow-up: plan, tasks and outcomes on each person, **Change who follows up**, **Start follow-up plan** for older entries, and the **Team & messages** tab (heads, new-convert carers, helpers, wording with preview).
- Needs: `setup/supabase-followup-journeys.sql`, and re-running the Telegram webhook setup (`/api/telegram?setup=…`) so the bot receives button taps.

### 2026-12-15 — sharper "Find your place" photos
- Homepage tiles: photos were generated at most 640 px wide at quality 65 and stretched to fill tall tiles, so they looked soft. Now 480–1280 px at quality 80.

### 2026-12-14 — sign-in links instead of passwords; staff phone
- New logins: the server sends a one-time **choose your password** link plus the admin address by Telegram (church bot) and email (church Gmail via forms Apps Script kind `mail`, SECRET-guarded) — `src/lib/welcome.ts`, `src/lib/mailer.ts`. Password on "Add a person" is now optional (random hidden one if empty). Team list: **Send sign-in link** button (`invite` action). Forgot password now also emails.
- Team & access: **Phone / WhatsApp** field (`admin_staff.phone`, `setup/supabase-staff-phone.sql`), shown in the list as a WhatsApp link.
- Needs: SQL run, forms script redeployed, and ideally Supabase Email OTP expiry raised to 24 h so links last a day.
### 2026-12-14 — "Admin" quick pick
- Team & access quick pick **Admin**: ticks every section except Finance office and Approve spending (Team & access stays Full access only), including All forms (oversight), plus every Telegram alert.

### 2026-12-14 — "My forms" (everyone can build forms)
- Every team member can open Admin → Forms, build forms, and see only forms they made or that are shared with them (`forms.created_by`, `forms.managers`; RLS via `can_form()`; `setup/supabase-forms-owners.sql`). Full access, or the renamed **All forms (oversight)** section, sees every form. Forms made before this have no maker, so only full access sees them until shared.
- **Who can manage it** on each form: search the team by name, unit or email (`team_directory()` RPC); only the maker or oversight can change sharing (trigger `forms_guard`).
- Telegram alerts for a form's answers go to its maker and sharers automatically (`alertTeam(…, alsoUsers)`); the alert tick is renamed **All form responses**. Church inbox still gets every answer. Media preset no longer includes all forms. Resend checks the form is yours/shared.

### 2026-12-14 — form emails: admin link only to church inbox
- Forms script: extra "Also e-mail" recipients get a separate copy **without** the admin link (it now goes only to the church inbox). Admin → Forms warns that those addresses receive every answer. Needs forms script redeploy.

### 2026-12-14 — forgot password & two-step reset
- **Forgot password?** link added under every staff sign-in form (`src/scripts/signin.ts`). `/api/auth/forgot` makes a one-time Supabase recovery link and sends it to the person's own Telegram (their Team & access ID) — no email service needed; same reply whether or not the email is on the team; rate-limited; owners get a security alert. The link opens `/account/?reset=…`, which signs them in once (asks the 6-digit code if two-step is on) and shows the new-password form.
- **Reset two-step** button in Team & access (owners): removes a person's authenticator after a lost phone (`mfa_reset` in `/api/admin/staff`), with a security alert.

### 2026-12-14 — resend rewrites the Sheet tab
- **Resend to Sheet & email** now rewrites the form's Sheet tab with every answer (Apps Script `rebuild_`, kind `custom_rebuild`, guarded by Script Property `SECRET` = SHEETS_SYNC_SECRET), so no duplicates; emailing the shown answers is optional (second prompt). Form tabs are written as plain text so phone numbers keep their leading 0. Forms script must be redeployed (New version).

### 2026-12-14 — form results views
- Admin → Forms → answers now opens on **Summary** (like Google Forms): totals, responses per day, and per question a ranked bar tally (nominee/name/choice questions; names grouped ignoring titles and case, e.g. "Bro Banji" = "banji"; 🏆 leader and tie warning; click a bar to see who chose it), number stats, and text answer lists. Also **Question** (one question, every answer), **Table** (spreadsheet grid) and **Individual** (the old list). New **Results CSV** exports the tallies. Default filter is now All.

### 2026-12-14 — resend form answers
- Admin → Forms → answers: **Resend to Sheet & email** sends the answers shown to the forms Apps Script again (`/api/admin/forms-resend`, forms team only). Used after the deployed script lacked `custom_` and award nominations were emailed as blank prayer requests.

### 2026-12-13 — backup emailed off-account
- `setup/full-backup-apps-script.gs` now also emails each weekly zip, with a SHA-256 fingerprint, to an address outside the church Google account (attachment skipped over 20 MB). Re-run `backupNow` once to approve the new email permission.

### How settings reach every page (architecture)

- `src/middleware.ts` → `loadSettings()` in `src/lib/settings.ts` reads `site_settings` and `page_seo` with the public key (2.5 s timeout, cached 60 s per server instance) and writes the saved values **into the same shared objects** exported by `src/data/site.ts` (`site`, `services`, `branches`, `announcement`, `giving`, `dailyPrayer`, `seo`, `geo`). So the ~30 components that import them need no changes. If the database can't be reached, the last good values (or the defaults) stay.
- `src/layouts/Base.astro` applies per-page SEO overrides, adds geo meta tags and `GeoCoordinates`/`Place` to the Church JSON-LD, and embeds the settings as `<script id="ds-settings">` so browser scripts (service countdowns, "Today" bar) match the page.
- Vercel ISR (`isr: { expiration: 60 }` in `astro.config.mjs`) keeps pages fast: the cached copy is served, and refreshed in the background at most once a minute.
- Courses are applied like settings: saved `course-<slug>` page content is laid over `courseDefaults` (`src/data/learn.ts`) into the shared `courses` list, so the Learn page, class pages, sign-up forms and menus all follow.
- Page content works the same way: the middleware also loads `page_content`, and pages call `pageContent('home')` (`src/lib/content.ts`) → `t()`, `html()`, `list()`, `img()`, `shown()`, `order()`, each falling back to the defaults in `src/data/content.ts`.
- Item pages (`/sermons/[slug]`, `/events/[slug]`, `/pastors-desk/[slug]`, `/sermon-discussions/[slug]`, `/learn/[course]`) look their item up per request and show the 404 page if it doesn't exist. They're listed for Google through `customPages` in the sitemap config. `/events/[slug].ics` is still prerendered.

### How a builder form works

`/forms/<slug>/` (or `<CmsForm slug="…" />` in any `.astro` page) draws the form from `forms` → the browser checks required answers → `POST /api/forms/<slug>` checks everything again against the form (`checkAnswers` in `src/lib/forms.ts`), blocks bots (hidden field + rate limit), refuses closed/draft forms, saves to `form_responses` with the service key, then sends the Telegram alert and posts `kind=custom` to the forms Apps Script (`PUBLIC_FORMS_URL`) for the Sheet tab and e-mail. New questions added later get new Sheet columns at the end.

### Making another page editable

1. Add the page to `cmsPages` in `src/data/content.ts`: sections, fields (`text`, `textarea`, `link`, `image`, or `list` with item fields) and the current text as `default`.
2. In the page, `const c = pageContent('<id>')` and swap the fixed text for `c.t('section.field')`, `set:html={c.html(…)}` for multi-line text, `c.list(…)` for lists, and `c.img(…)` (uploaded photo, else the built-in `<Image>`).
3. It appears in Admin → Page content automatically. Record it in the change log.

### Styling rules (public pages)

- Write new styles as Tailwind classes with the `tw:` prefix; variants go before it: `tw:md:grid-cols-2`, `tw:hover:border-orange`, `tw:dark:bg-surface`.
- **Brand colours are unchanged and only come from `global.css`.** Tailwind's stock colours are switched off; the palette is `orange`, `orange-hover`, `gold`, `purple`, `purple-deep`, `purple-ink`, `ink`, `cream`, `paper`, plus theme-aware `text`, `muted`, `purple-text`, `line`, `surface`, `tint`, `on-orange`, and `white`/`black`.
- Site tokens: type `tw:text-step--1 … tw:text-step-5`; spacing `tw:p-space-2xs … tw:p-space-3xl`, `tw:px-gutter`; radius `tw:rounded-site`, `tw:rounded-site-lg`; `tw:shadow-site`; fonts `tw:font-serif`/`tw:font-sans`.
- Breakpoints match the site: `sm` 600px, `md` 900px, `lg` 1080px, `xl` 1280px, `2xl` 1920px.
- Tailwind classes win over `global.css` (`!important`); there's no global reset, so unconverted pages are untouched. Keep using `.container`, `.section`, `.btn`, `.eyebrow` from `global.css` where they fit.
- Convert a page when it's rebuilt or made editable; delete its old `<style>` rules once they're replaced, and compare screenshots before/after (phone, desktop, dark) — conversions so far match the old look pixel for pixel. Use exact pixel values where the old CSS used px (`tw:size-[48px]`, not `tw:size-12`, because the site's rem shrinks on phones), and `tw:px-0` on lists that only set vertical padding.
- **Every public page is on Tailwind**, plus the header, footer and all shared public components. Only small `<style>` blocks remain, and only where Tailwind can't reach: keyframes, and HTML that a script builds after the page loads (sermon audio rows and player queue, the month grid on the calendar, live chat messages, prayer excerpts, this week's bulletin, Vision 2030 prayer points and milestones). Still on `global.css`/scoped CSS: the admin pages, the media-team prayer-points editor and the student portal (internal tools, converted when they're next rebuilt). `JoinWays` and `FeatureBand` aren't used on any page and were left as they are.
- Things to watch when converting: Tailwind classes are `!important`, so **they beat inline styles a script sets** — if a script sets `style.width` (progress bars), put the starting value in a `style="width:0"` attribute, not a `tw:w-0` class. If a script replaces an element's `className`, its styles must stay in the `<style>` block. Keep the class names scripts look up (`.chip`, `.on`, `.status`, `.goal`, `.player`, `.track`, …). `[hidden]` always wins over display classes (rule in `tw.css`).

### React, Tailwind & shadcn/ui rules (admin)

- React only for admin screens: `client:only="react"` islands under `src/components/cms/`. Public pages stay Astro.
- `src/styles/ui.css` is imported only by those islands. It has **no global Tailwind reset** (a small reset applies only inside `.ui` and shadcn parts with `data-slot`), utilities are `!important`, and Tailwind scans **only** `src/components/ui` and `src/components/cms` (`source(none)`) so it never generates classes like `container`/`hidden` that clash with the site's own.
- shadcn colours are `--ui-*` variables mapped to the brand (`--orange`, `--paper`, `--text`, `--line-dark`…), so light/dark follow the site switch. Primary buttons use dark text on orange (contrast).
- shadcn components live in `src/components/ui/` (copied from the official repo; the online registry is blocked in our build environment — copy new ones from `github.com/shadcn-ui/ui`, `apps/v4/registry/new-york-v4/ui`, and change `@/registry/new-york-v4/ui/` imports to `@/components/ui/`). Helper: `cn()` in `src/lib/utils.ts`. Import alias `@/` → `src/` (`tsconfig.json`).

---

## Where things live

| What | Where |
|---|---|
| Default church facts (service times, branches, phones, socials, giving, "New here?" bar, SEO & geo defaults) | `src/data/site.ts` — overridden by Admin → Site settings |
| Settings loader / per-page SEO | `src/lib/settings.ts`, `src/middleware.ts` |
| Editable pages registry (sections, fields, defaults) / page text helper | `src/data/content.ts`, `src/lib/content.ts` |
| React admin islands / shadcn components / Tailwind entry | `src/components/cms/`, `src/components/ui/`, `src/styles/ui.css` |
| Page shell, `<head>`, SEO, JSON-LD | `src/layouts/Base.astro`; admin frame `src/layouts/Admin.astro` |
| Colours, fonts, spacing (design system, light & dark) | `src/styles/global.css` |
| Header (back arrow, LIVE badge, menu, drawer) / footer / Today bar | `src/components/Header.astro`, `Footer.astro`, `TodayBar.astro` |
| Homepage | `src/pages/index.astro` → `QuickLinks`, `Hero`, `WatchLive`, `VisionBand`, `Explore` |
| Admin home and tools | `src/pages/Jay-of-clay-09/*` (+ `/live/admin/`, `/pastors-desk/admin/`, `/testimonies/admin/`, `/sermon-discussions/admin/`) |
| Admin sections, alert kinds, presets | `src/data/admin.ts` |
| Server endpoints | `src/pages/api/*` |
| Events, sermons, letters, courses, Vision 2030 data | `src/data/events.ts`, `sermons.ts`, `letters.ts`, `learn.ts`, `vision.ts` |
| Photos (auto-resized to WebP at build) | `src/assets/photos/` |
| Old pages not yet rebuilt | `public/` — served at their original URLs |
| Redirects for old addresses | `vercel.json` (regex sources like `/partner_with_us(/.*)?` so they work with or without the trailing slash) and `redirects` in `astro.config.mjs` |
| Database scripts (run in order of need; all safe to re-run) | `setup/supabase-*.sql` |
| Google Apps Scripts | `setup/*.gs` |
| Step-by-step setup (accounts, Supabase, Telegram, push, Gemini…) | `setup/LIVE-SETUP.md` |
| SEO files | `public/robots.txt`, generated `sitemap-index.xml` |

### Public pages

`/` · `/about/` (history, leadership, mission & vision, pledge, statement of faith) · `/visit/` · `/plan-a-visit/` · `/live/` (+ prayer points, NMNM (New Morning New Mercy)) · `/sermons/` (+ `/sermons/audio/`, each sermon) · `/sermon-discussions/` · `/pastors-desk/` · `/events/` · `/calendar/` · `/announcements/` · `/testimonies/` · `/learn/` (+ School of Ministry, student portal, certificate check) · `/ministries/` · `/give/` · `/vision-2030/` (+ `/vision-2030/report/`, short link `/souls`) · `/new-life/` · `/power-for-exploit/` · `/404`

---

## Admin sections (who can do what)

Owners ("Full access") see everything. Everyone else sees only the sections ticked for them in **Team & access**. Sections: `live`, `sermons`, `pastors_desk`, `testimonies`, `announcements`, `learn_fc`, `learn_dc`, `learn_som`, `treasury`, `finance`, `approve`, `requests` (everyone), `attendance`, `followup`, `vision`, `content` (Page content; in the Media preset), `forms` (Forms; in the Media preset), `events` (Special events; in the Media preset), `settings`. Alert kinds also include `forms` (Form responses). Presets: Pastor's Office, Media, Treasury, Finance office, Pastor, Department head, Protocol…

Telegram alerts per person: first timers, planned visits, salvation responses & souls won, prayer requests, testimonies, class registrations, book orders.

---

## Server settings (Vercel → Settings → Environment Variables)

Never paste secrets into chat or commit them. Use the **Secret/Sensitive** type in Vercel.

| Name | What it's for |
|---|---|
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` | Public database address and key (safe in the browser; RLS protects the data) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only full access (forms, sync, alerts) — **secret** |
| `PUBLIC_SITE_URL` | `https://www.dayspringsc.org` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | AI features |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_NOTIFY_CHATS` | Telegram bot — **secret** |
| `TELEGRAM_ANNOUNCE_CHAT` | Optional: channel for “new audio” posts (e.g. `@dayspringSC`); defaults to the first of `TELEGRAM_SOURCE_CHATS` |
| `PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push |
| `SERAPHMEDIA_WEBHOOK_KEY` | The `?k=` in the webhook address on Seraphmedia — **secret** |
| `SERAPHMEDIA_CONTROL_KEY` | Go live and Stop in the admin. Made on Seraphmedia: Live studio → Your website → Create control key, on the channel in `site.seraph.control`, allowed to start and end broadcasts (not delete replays) — **secret** |
| `SERAPHMEDIA_CHAT_KEY` | Sends our live chat messages to Seraphmedia's chat. Made in the same place, on the same channel — **secret** |
| `SHEETS_SYNC_SECRET`, `CRON_SECRET` | Google Sheets sync and scheduled jobs — **secret** |
| `PUBLIC_FORMS_URL`, `PUBLIC_RESPONSES_SHEET_URL` | Apps Script form endpoint and the responses sheet link |
| `VERCEL_DEPLOY_HOOK_URL` | Optional rebuild hook (no longer needed for settings) |

---

## Database scripts

Each `setup/supabase-*.sql` is additive and safe to run again. Applied on the live project so far: admin roles, chat, announcements, office alerts, learning (+ classes, content, extras, trash), exams, finance, sheets sync, prayer excerpts (+ tidy), testimonies move, live extras, more, vision, **vision-souls**, **cms-settings**, **cms-pages**, **cms-forms**, **cms-events**.

`supabase-cms-events.sql` — table `church_events (slug, data jsonb = the whole event, hidden, updated_at, updated_by)`; public read, `has_access('events')` writes; the events team may upload flyers/photos to `site-media`.

`supabase-cms-forms.sql` — tables `forms (slug, title, intro, fields jsonb, settings jsonb, published…)` and `form_responses (form_id, data jsonb, name, phone, email, status, note, page…)`; published forms are public to read; answers are written only by the server and read/updated only with `has_access('forms')`; `form_counts()` for the admin list.

`supabase-cms-pages.sql` — table `page_content (page, value jsonb {text, hidden, order}, updated_at, updated_by)`; anyone reads, `has_access('content')` writes; public Storage bucket `site-media` (JPG/PNG/WebP, 8 MB) that the content and settings teams can upload to.

`supabase-cms-settings.sql` — tables `site_settings (key, value jsonb, updated_at, updated_by)` and `page_seo (path, title, description, og_image, noindex…)`; anyone can read, `has_access('settings')` can write; a trigger stamps who changed it.

---

## Brand

- Orange `#FF6600`, purple `#423E61`, gold `#FFC93C` (logo)
- Headings: Libre Baskerville (web version of Baskerville Old Face). Body: DM Sans.
- Text on orange must be dark (white on `#FF6600` fails contrast).
- Light & dark themes follow the device, with a switch in the header.

## Live stream

No API key needed for video. The LIVE badge and homepage Watch card show "live" only when YouTube or Seraphmedia is really on air (`src/scripts/onair.ts`), never by service time alone. Off air, the latest message is shown.

---

## Roadmap

CMS / admin-editable site (requested 13 Dec 2026):

1. ✅ **Site settings & SEO/geo** (this release).
2. 🔄 **Page text & sections** — done for Homepage (incl. section order/on-off and tiles), What to Expect, About Us, Mission & Vision, Statement of Faith, Our Pledge (heading), New life in Christ, Give, Ministries, Children's Church, Footer and 404. Still to add: History, Leadership, Plan a visit, Learn, Live, Vision 2030 text, Power For Exploit, Events.
3. ✅ **Form builder** — build/publish any form, answers in admin + Telegram + Sheet & e-mail copies; place a form on the Homepage, What to Expect, About, Mission & Vision, Give, Ministries or Children's Church ("A form on this page"); wording (and where safe, choices) of every built-in form editable — salvation/prayer, Plan your visit, testimony (incl. kinds of testimony), book order, class sign-up, souls won. Their questions' field names stay fixed because they feed Testimonies, E-learning, Follow-up and the Sheet.
4. ✅ **Lists** — special events (Admin → Special events); branches & giving accounts (Site settings); ministries, leaders and the three classes (Page content); menus (Admin → Menu).
5. ⏳ **Next** — convert the remaining pages to Tailwind as they're touched (Give, Events, Testimonies, Plan a visit, Learn, Live, Sermons, Vision 2030, header/footer). (Live and Sermons are filled automatically from YouTube/Telegram and need no text editing.)

Waiting on content: Foundational PDFs, Discipleship details, Oke-Aro pin, Camp testimonials, two Vision 2030 branch prayer-point verses, December souls target and theme.

---

## Change log

Newest first. One line per major change.

### 2026-12-31 (discussion guides: fair ratings, less waste)
- **Unfair low ratings fixed:** since 30 Dec some models answered the check for the highlights only, and the summary and scriptures were counted as "not found in the recording". The check now asks for highlight scriptures separately, and an answer that leaves anything out is never used for a rating: another model is asked. `setup/guides-rate-again-2026-12-31.sql` puts the guides marked down this way back for rating.
- **Less of the free allowance wasted:** answers sent as a bare list are understood, a model that gives no answer in 6 minutes is passed over (it was 15 and the try was lost), and no message uses more than three bad answers a day.
- **Order:** new uploads and what the team asks for, then drafts that only need a rating, then older messages without a guide; each newest first.
- **The job is started twice an hour**, because GitHub skips some scheduled starts. Still one run at a time.

### 2026-12-30 (scriptures on the sermon discussions)
- **Scriptures open on the page:** resting the mouse on a scripture, or tapping it on a phone, shows its text (KJV) in a small box (`components/sermons/ScriptureLink.astro`, `lib/bible.ts`). The Bible is in `public/bible/kjv/`, one file per book, loaded only when a scripture is opened. A reference that can't be read still links to Bible Gateway.
- **One scripture under each highlight:** the one the preacher used for that point, taken from the guide's own list, or nothing. `scripts/transcribe_audio.py` finds it while it listens to rate a guide; guides published before today are listened to once more for this only, and nothing else in them changes. The team can edit it in Admin → Discussion guides (a last line `Scripture: John 3:16` under the point).
- **"Home Cells" is now "Clusters"** on the discussion pages and in new guides. `setup/guides-clusters-2026-12-30.sql` changes the wording in the guides already written.

### 2026-12-29 (filters on Sermon Discussions)
- **Sermon Discussions page** (`/sermon-discussions/`): search (title, preacher, topic, scripture, summary), preacher, series, year and order, each choice with its count. The filters stay in the address, so Back returns to the same list and a filtered list can be shared. New guides join the choices by themselves; a series is listed once two of its messages have discussions. Audio and video discussions are now in one list by date, and preachers' names have one spelling. Series names come from `scripts/series.ts`, shared with the audio library.
- **Sample guide removed:** "How to Be Led by God" (video `wx8LQXTrqbM`) was a sample, not the preacher's message, and no real guide or recording of it exists in the audio library. The video itself stays under Sermons.

### 2026-12-29 (share menu in dark theme)
- **Share menu** (`scripts/share.ts`, used on Live, sermons, audio library, events, testimonies, Pastor's Desk and Vision 2030): the words were near-black on a dark menu in dark theme; they now follow the theme, and the menu has a thin outline. The Live page's share icon is larger and clearer.

### 2026-12-29 (steering people to sermon discussions)
- **Discussion shortcut** in the homepage's icon row on phones and tablets (`QuickLinks.astro`), after Sermons. It was in the top bar for a few hours; Samuel wanted it in this row instead.
- **Audio library:** every message with a published guide shows a "Sermon discussion" button, also in the player. When such a message ends, the player (and the bottom player on other pages) offers "Discuss this message". All appear by themselves once a guide is published.
- **Homepage card for the newest discussion** (`DiscussionCard.astro`, `lib/latest-discussion.ts`): "This week's discussion" while the message is under 8 days old, then "Latest sermon discussion". Can be moved, renamed or hidden in Admin → Page content → Homepage. Sections added after an order was saved now slot into their built-in place instead of the end (`sectionOrder`).
- **Share on WhatsApp** button on each discussion (`ShareWhatsApp.astro`).

### 2026-12-13 (weekly backup)
- **Weekly full backup to Google Drive** (the free Supabase plan keeps no restorable backups): `/api/sync/export?sheet=backup` (needs `SHEETS_SYNC_SECRET`) returns every church table; `setup/full-backup-apps-script.gs` saves it as a dated zip in Drive → "Dayspring website backups" every Sunday 11 PM, keeping 26 (six months). Set-up steps are at the top of the script.

### 2026-12-13 (sign-in security)
- **All staff sign-ins go through the website's server** (`/api/auth/signin`, `src/scripts/signin.ts`): 5 wrong passwords in 15 minutes lock the account for 15 minutes (enforced in the database too, so a locked account's open sessions also stop working); every sign-in and wrong password is logged (Team & access → Sign-in log); Telegram **Security** alert for a lockout and for a sign-in from a new device (quiet the first time after go-live).
- **Two-step sign-in** (authenticator-app code) on the password page (`/account/#two-step`). Once someone turns it on, the database refuses their admin access until the code is entered. Full-access accounts see a reminder until it's on.
- **Stronger staff passwords:** at least 10 characters with letters and a number, checked by the website (password page and Team & access), since the free Supabase plan doesn't offer password rules or leaked-password checks.
- **Automatic sign-out** after 30 minutes without activity on admin pages (activity in any open tab counts).
- Database: `setup/supabase-signin-security.sql` (`auth_events`, `signin_locked()`, `staff_gate()` used by `has_access`, `can_branch`, `is_chat_admin`, `my_access`).

### 2026-12-13 (forms limits, live fixes, quick pick, security pass 1)
- **Forms:** new switch "One answer per person": each phone number can answer once (0803…, +234 803… count as the same); checked on the server and locked in the database (`setup/supabase-forms-once.sql`). New question type **Nominee (one name only)**: rejects lists like "John, Mary", "Tolu & Seun", "Ade and Bisi".
- **Live alerts:** if Seraphmedia comes back within 20 minutes of a break, no new "we're live" alert goes to Telegram or phones (table `live_seen`).
- **Live chat starts fresh each stream:** viewers see messages from 1 hour before the stream began; 30 minutes after it ends the room is clear. Admins still see everything; messages older than 30 days are deleted (`setup/supabase-chat-fresh.sql`).
- **Team & access quick pick:** roles can be combined; each role ticks its admin parts **and** its Telegram alerts, with a line saying how many were ticked and a reminder to add the Telegram ID.
- **Database changes applied** (chat cutoff, one-per-phone index, function and table locks); checked as a visitor: old chat hidden, public pages (testimonies, forms, Vision stats, prayer count) still load, money and exam actions refused. Remaining advisor notes are deliberate: the helper functions used inside the row rules must stay callable, and `public_testimonies` is the safe public window onto testimonies (approved + public only, no phone or email).
- **Package check:** the 8 remaining `npm audit` warnings are in build-time tools (Vercel's bundler, the SVG optimiser), not in code the live site runs.
- **Security pass 1:** security headers on every page (HSTS, no framing by other sites, no sniffing, strict referrer, camera/mic/location off); admin pages sent with no-store and noindex; the admin address removed from every public page and script — public pages ask `/api/admin/home` with the person's sign-in and only team members get it; rate limit on push sign-ups; database hardening script (`setup/supabase-security-hardening.sql`): internal functions can't be called from outside, sign-in-only actions closed to visitors, fixed search paths. No source maps are published and the site writes nothing to the browser console.

### 2026-12-13 (admin address moved)
- **The admin area moved from `/admin/` to `/Jay-of-clay-09/`** (capital J — the address is case-sensitive). `/admin/` now shows "page not found". Every link that pointed to it was updated: the admin menus, the "Back to Admin" links on the Pastor's Desk, Live, Testimonies, Sermon Discussions and prayer-points pages, the student portal, the password page, and the links in Telegram/email alerts (money requests, follow-up, forms, classes, first timers). The robots.txt line naming the admin folder was removed so the address isn't advertised. Sign-in is still what protects the admin; the new address only keeps it out of casual sight. Links in alerts sent before this change still point to `/admin/` and won't open.
- Fixed while doing this: the new-testimony alert linked to a page that didn't exist; it now opens `/testimonies/admin/`.

### 2026-12-13 (new homepage design)
- **Homepage redesign** (approved on the design canvas): the welcome area keeps the photo and logo, with the line now in the serif font, the three round buttons replaced by one bar of three wide buttons (Plan your visit in orange, Service times, About us) and a new "Next service" strip with a "See all times" button. Watch online puts the video first; Vision 2030 shows all seven goals in one row; Find your place uses taller photo tiles and white link cards; the phone shortcut strip under "New here?" still scrolls, now as tiles with gold icons. **New footer on every page**: sunrise line on top, service times with SUN/TUE/THU badges, icons for addresses, phones and email.

### 2026-12-13 (all public pages on Tailwind)
- **The rest of the public site moved to Tailwind**: header (menus, phone drawer, announcement bar), footer, Give, Plan a visit, Special events and event pages, Testimonies, Announcements, Calendar, Learn (classes, School of Ministry, certificate check), Power for Exploit, Sermons (list, sermon page, audio library, sermon cards and video player), Pastor's Desk, Sermon Discussions, Live (page, chat, prayer count, respond forms), NMNM (New Morning New Mercy), Vision 2030 (page and souls report), My password, and the shared bank-account card, notify button, class sign-up form and "Today" bar. Each page was checked with before/after screenshots on phone, desktop and dark mode, and the script-driven states (on air, playing, menus open, copied, forms sent) were checked the same way; they match.
- One intended difference: the numbers on the live page's prayer points list are now gold, as the old CSS meant them to be (it never reached that list because the script builds it).

### 2026-12-13 (Tailwind pages)
- **Homepage and 12 content pages moved to Tailwind** (see Styling rules for the list). Their scoped CSS was replaced by `tw:` classes; screenshots before/after (phone, desktop, dark mode) match. Shared pieces converted: PageHeader (incl. breadcrumbs) and AboutNav, so every page that uses them is on Tailwind for its header.

### 2026-12-13 (goal wording, portal date)
- Page content → Vision 2030 → **Wording of each goal** (sentence, label after the number, short name) — applied site-wide (Vision 2030 page, homepage band). Targets/progress unchanged in Admin → Vision 2030.
- The **student portal** now uses the School of Ministry first-class date and class times saved in Page content.

### 2026-12-13 (History, Vision 2030, School of Ministry)
- Page content gains **Our History** (story paragraphs, headings, timeline), **Vision 2030** (headings and text of every section; targets/progress stay in Admin → Vision 2030) and **School of Ministry (admissions & faculty)**: applications open/closed switch, intake, duration, first class date, in-person/online details and fees, requirements, faculty with photo upload — applied site-wide (page, calendar). New field type `toggle` in Page content. Note: the student portal's class schedule still uses the built-in first-class date.

### 2026-12-13 (menus, leaders, classes, all form wording)
- **Admin → Menu** (section `settings`): edit the top menu and phone menu; Special Events dropdown fills itself with the next events (default on, 4 events) and never links to hidden events.
- **Page content** gains **Leadership** (leaders list with photo upload, bios), the **three classes** (name, description, who it's for, intro, outcomes, facts, lessons — applied site-wide), and the wording of the **testimony** (incl. kinds of testimony), **book order**, **class sign-up** and **souls-won** forms.

### 2026-12-13 (special events)
- **CMS stage 4 — Admin → Special events** (new section `events`, in the Media preset): list of all events (upcoming / past, Added / Changed / Hidden badges); full editor with uploads for flyers and speaker photos; hide/show, delete added events, back to built-in version. Table `church_events` (migration `cms_events`). The site merges saved events into its event list on each refresh (`src/lib/settings.ts`), uploaded flyers/photos are shown as plain images, and `/events/<slug>.ics` is now drawn on request so new events get calendar files.

### 2026-12-13 (forms on pages)
- **"A form on this page"**: Homepage (in the section order), What to Expect, About Us, Mission & Vision, Give, Ministries and Children's Church can show any published form from Admin → Forms, picked from a dropdown in Page content (`FormSlot.astro`).
- **Salvation & prayer form** (New life, Live) and **Plan your visit** (page and form) now take their wording, choices and thank-you messages from Page content (group "Forms on the site"). Field names are unchanged, so Sheet, e-mail and Telegram copies work as before.

### 2026-12-13 (form builder)
- **CMS stage 3 — Admin → Forms** (new section `forms`, in the Media preset): build forms with 12 question types, required answers, options, help text; publish at `/forms/<slug>/` (Tailwind-styled, phone-friendly); answers list with new/done/archived, notes, WhatsApp/Call, search and CSV; optional closing date and answer limit. Tables `forms`, `form_responses` (migration `cms_forms`). New alert kind "Form responses". Forms Apps Script gained `kind=custom` (one tab per form, e-mail copy, extra addresses) — **the script must be pasted and redeployed once** (see `setup/forms-apps-script.gs`).
- shadcn buttons used as links no longer show the site's underline; question groups on public forms have no browser border.

### 2026-12-13 (more editable pages)
- Page content now also covers **About Us** (incl. pastor photo, values and cards, each section switchable), **Statement of Faith**, **Our Pledge** heading, **New life in Christ** (steps with verses, prayer, button), **Give** (headings and notes; accounts stay in Site settings), **Ministries** (list with photos; empty "When" uses the service time from Site settings; old #prayer / #bible-study links kept) and **Children's Church** (details list). Page headers on these pages take an uploaded photo.

### 2026-12-13 (Tailwind for the public site)
- **Tailwind CSS is now the main styling for public pages** (`src/styles/tw.css`, `tw:` prefix, loaded after `global.css`, which stays as the fallback). Brand colours unchanged and locked: only the site palette is available. Site breakpoints, fluid type/spacing and dark mode are Tailwind tokens. No reset, so existing pages are unchanged. The 404 page is the first page converted.

### 2026-12-13 (later)
- **Stack: React 19, Tailwind CSS 4 and shadcn/ui added — admin screens only.** No global Tailwind reset, `--ui-*` colour tokens mapped to the brand, Tailwind scans only the React folders; public pages load no React or Tailwind (checked).
- **CMS stage 2 — Admin → Page content** (`/Jay-of-clay-09/pages/`, new section `content`): edit words, lists (add/remove/reorder), photos (upload, shrunk to WebP in the browser) and, for the homepage, section order and on/off. First pages: Homepage, What to Expect, Mission & Vision, Footer, 404. Only changes from the built-in text are saved (`page_content`, migration `cms_pages`; bucket `site-media`). Unsaved-change warning, undo, "back to built-in text".
- Homepage tiles: small tiles always start on their own row; a photo tile without a photo gets a purple fill. "Watch online" text is editable, with the next live time added automatically.
- The visitor "Today" pill is hidden on admin screens.

### 2026-12-13
- **CMS stage 1 — Site settings & SEO/geo.** New `/Jay-of-clay-09/settings/` (section `settings`): church details, contact, socials, service times, NMNM (New Morning New Mercy), branches & map pins, "New here?" bar (with on/off), giving, search & sharing (home title, share picture, keywords, Search Console code, per-page title/description/share picture/hide from Google) and location. Saved in Supabase `site_settings`/`page_seo` (migration `cms_settings`), live within a minute.
- Site switched from fully static to **on-demand pages with Vercel ISR (60 s)**; middleware loads settings; item pages look up their item per request; sitemap lists item pages via `customPages` (55 URLs).
- SEO: geo meta tags, `GeoCoordinates`/`Place` per branch in JSON-LD, keywords, optional `noindex`.
- README rewritten: stack, architecture, admin sections, env settings, database scripts, roadmap and this change log.

### 2026-12-11 — 12
- **Homepage redesign for phones** (12 screens → 4.6): welcome with next service, live/latest message, Vision 2030 band, "Find your place" tile grid. "Give your life to Christ" moved to its own `/new-life/` page.
- **Vision 2030 souls-won reporting** (replaces the GOING Google Form): `/vision-2030/report/` (short link `/souls`), several souls per outing, converts go straight into Follow-up, monthly targets band, Souls won panel in Admin → Vision 2030 with labourers and CSV. Tables `vision_months`, `vision_souls`; public access revoked.
- **New domain www.dayspringsc.org** (calendar UIDs unchanged), sitemap and robots.txt, Search Console change of address.
- Removed the old Partner With Us page (links go to `/give/`); proper 404 page; old addresses redirect with or without the trailing slash.
- LIVE badge and Watch card only show live when really on air; Laibuga House map at its exact pin.

### 2026-12-06 — 10
- Pastor's Desk proofreading on paste (grammar/spelling only, each fix listed with Undo).
- Browsers no longer autofill e-mails into search boxes.
- E-learning: Trash for students, add existing students to a class; apply-first student portal approved in admin.
- Live audio: own Seraphmedia player with reconnect and lock-screen controls; on-air monitor; schedule cards.
- Alerts: per-person Telegram alerts; Pastor's Office preset; "Ask for money" for every team member.
- Announcements: admin paste box, AI sorts into sections, "This week" on the Announcements page with add-to-calendar.
- Calendar: Android opens Google Calendar; iPhone one-tap Apple Calendar.
- Dark theme fixes; Pastor Collins' portrait.

### 2026-12-05
- Light & dark theme site-wide; slide-in phone menu; app-like phone sizing; homepage shortcuts.
- Share menu (phone share sheet / desktop menu); clearer form e-mails.
- Vision 2030 public dashboard, Global Intercessory Network, prayer manual, admin progress page; Camp Nehemiah page.
- Give page: bank accounts with tap-to-copy; NMNM (New Morning New Mercy) excerpts weekdays only; old addresses redirected.
- iPhone menu and scroll fixes; unit renamed to Creative Arts and Content Creation.

### 2026-12-04
- E-learning split per class (Foundational, Discipleship, School of Ministry) with separate access.
- **Finance**: accounts & balances, money in/out with AI receipt reading, requests → Pastor's approval → payment → receipts, budgets, projects, payroll, statements, branches, daily Sheets backup; bank & cash with PDF statements, matching and bank alert e-mails.
- Own password page; student portal redesign; School of Ministry schedule and lesson notes.
- **Exams**: AI-arranged papers, full-screen exam with leave detection, server timer, AI-assisted marking.

### 2026-12-03
- **Admin**: team accounts with access by section and branch; Treasury, Attendance and Follow-up dashboards.
- Google Forms/Sheets sync (first timers → Follow-up, Foundational applications → E-learning).

### 2026-12-02
- Audio library (tabs, series, speakers, queue player), Telegram sermons via Internet Archive, sermon pages with discussion guides and one-click transcribe + draft.
- Live page: Seraphmedia audio, Telegram live, NMNM (New Morning New Mercy) daily, prayer points, I'm-praying count, alerts.
- About: pastors, Our Pledge; testimonies from admin; NMNM (New Morning New Mercy) excerpts from Telegram.
- One admin home (`/Jay-of-clay-09/`); Announcements and Power For Exploit pages; e-learning portal with lessons, quizzes, assignments and certificates; School of Ministry front door.

### 2026-12-01
- Setup guide for church-owned accounts; Plan your visit page with map and form; three church phone lines; Testimonies page with consent and review.
