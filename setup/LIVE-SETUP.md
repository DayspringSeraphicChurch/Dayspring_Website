# Live page setup (all free)

The live page works without any of this; chat runs in "preview" mode and forms don't send.
These three steps switch them on. About 20 minutes, done once, signed in as the church Gmail.

## 0. Accounts: everything in the church's name

Use the church Gmail (dayspringingseraphs@gmail.com) for every account below, so nothing depends on one person.

| What | What to do |
|---|---|
| **GitHub** (where the code lives) | Create a free GitHub account with the church Gmail. If the current repository belongs to someone else, they can transfer it: repository → Settings → Danger Zone → Transfer ownership → the church account. Or the church account simply receives the new code from scratch. |
| **Vercel** (what runs the website) | Create a free (Hobby) Vercel account with the church Gmail and choose *Continue with GitHub* using the church GitHub. Then **Add New → Project → Import** the church repository. Moving a project between two free Vercel accounts usually needs a paid plan, so starting a fresh project is the simple, free route. |
| **The domain** (dayspringsc.org) | Find out where it was bought (the registrar, e.g. Whogohost, Namecheap, GoDaddy, or Vercel itself). The church must hold that login. Then add the domain to the new Vercel project (Settings → Domains). If Vercel says it belongs to another account, either the previous person removes it from their project (or uses Domains → ⋯ → Move), or Vercel asks you to prove ownership by adding a TXT record at the registrar. |
| **Supabase** (chat, audio list, letters) | Create it new with the church Gmail (step 1). |
| **Telegram bot, Google Sheet, Gemini key, cron-job.org** | Create them with the church Gmail or church Telegram. |

After the new Vercel project works on the domain, the previous person can delete their old project.

Tip: give a second trusted person access too (Vercel and Supabase free plans allow one owner; share the church Gmail password safely with the pastor or a second leader, ideally with 2-step verification on the Gmail).

## 1. Chat: Supabase (free plan, up to 200 people chatting at once)

1. Create a free account at supabase.com, then **New project** (region: closest available, e.g. Frankfurt or London).
2. **SQL Editor → New query**, paste all of `setup/supabase-chat.sql`, then **Run**.
3. **Authentication → Users → Add user**: an email and password for the media team (one per person if you like).
4. Copy that user's **ID**, then in **SQL Editor** run:
   `insert into public.chat_admins (user_id) values ('PASTE-THE-ID-HERE');`
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key.

The free project pauses after 7 days with no activity. Weekly services keep it awake; if it ever pauses, press **Restore** in Supabase.

Then in **SQL Editor** run all of `setup/supabase-more.sql` too (notifications, Telegram audio, discussion guides). In **Project Settings → API** also copy the **service_role** key (secret: it only goes into Vercel, never anywhere else).

## 2. Prayer requests and salvation responses: Google Sheet + church email

Follow the steps at the top of `setup/forms-apps-script.gs`. You end with a Web app URL ending in `/exec`.

## 3. Tell the website

Vercel → the project → **Settings → Environment Variables**, add:

| Name | Value |
|---|---|
| `PUBLIC_SUPABASE_URL` | Project URL from step 1 |
| `PUBLIC_SUPABASE_ANON_KEY` | anon public key from step 1 (safe to be public; the database rules protect it) |
| `PUBLIC_FORMS_URL` | Web app URL from step 2 |
| `PUBLIC_RESPONSES_SHEET_URL` | (optional) link to the Google Sheet, shown on the admin page |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key from step 1 (secret) |
| `PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | from step 4 |
| `CRON_SECRET` | any long random password you make up (step 4) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_SOURCE_CHATS`, `TELEGRAM_ADMIN_IDS`, `TELEGRAM_NOTIFY_CHATS` | from step 5 |
| `VERCEL_DEPLOY_HOOK_URL` | from step 6 |

Then **Deployments → Redeploy**.

## 4. "Notify me when we go live" (free)

1. On any computer with Node: `npx web-push generate-vapid-keys`. Put the Public Key in `PUBLIC_VAPID_PUBLIC_KEY` and the Private Key in `VAPID_PRIVATE_KEY`.
2. Make up a long random `CRON_SECRET`.
3. At cron-job.org (free) create a job that opens
   `https://www.dayspringsc.org/api/notify.json?key=YOUR_CRON_SECRET`
   every 2 minutes, all day, every day (Africa/Lagos). It also runs the 7 AM follow-up tasks, imports
   live replays and records online attendance, so it must not be limited to service times.
   It only sends when YouTube says you're live, and only once per stream.
4. The **Notify everyone** button on /live/admin/ sends one by hand at any time.

iPhone users must first add the site to their home screen (Share → Add to Home Screen); the button tells them how. Everyone else just taps the bell.

## 5. Telegram bot (audio on the website + "we're live" posts in the group)

1. In Telegram, message **@BotFather** → `/newbot` → name it e.g. "Dayspring Website". Copy the token → `TELEGRAM_BOT_TOKEN`.
2. Add the bot to the Dayspring Telegram group (and Pastor Sam's channel if wanted) **as an admin**.
3. `TELEGRAM_SOURCE_CHATS` = `@dayspringSC` (comma-separate more). `TELEGRAM_NOTIFY_CHATS` = where the "we're live" post should go, e.g. `@dayspringSC`.
4. Make up a long random `TELEGRAM_WEBHOOK_SECRET`.
5. After redeploying, open once in a browser: `https://www.dayspringsc.org/api/telegram?setup=YOUR_TELEGRAM_WEBHOOK_SECRET` → it should say `"ok":true`.
6. Each media-team member sends `/start` to the bot privately; it replies with their Telegram ID. Put the IDs in `TELEGRAM_ADMIN_IDS` (comma-separated) and redeploy.

From then on every audio or voice message posted in the group appears on **/sermons/audio/**. Old ones: forward them to the bot privately. Bot commands: `/list`, `/title 12 New title`, `/hide 12`, `/show 12`.
Telegram only lets bots fetch files up to 20 MB; bigger files are listed with a "plays on Telegram" link. Export sermons at 48 kbps mono to stay under 20 MB (about 45 minutes per 16 MB).

## 6. Discussion guides with AI (free)

1. Vercel → project → **Settings → Git → Deploy Hooks** → create one (branch `main`) → copy the URL → `VERCEL_DEPLOY_HOOK_URL`.
2. Get a free Gemini key at aistudio.google.com/apikey (church Gmail).
3. Open **/sermon-discussions/admin/**, sign in, pick the sermon. Choose where the audio is (YouTube section, Telegram audio or an audio file), press **Transcribe with AI**, correct the transcript, then **Draft guide with AI**. Check every line, then **Publish**. The page updates about a minute later.

## 7. From the Pastor's Desk

Open **/pastors-desk/admin/**, sign in, press **+ New letter**. Either type the letter, or paste a Facebook post and press **Tidy with AI** (it only fixes formatting and typos). Check the preview, then **Publish**.

## 8. Exams (Foundational, Discipleship, School of Ministry)

1. Supabase → SQL Editor → run **supabase-exams.sql** once (after the e-learning ones).
2. Open **Admin → Exams**. Press **+ New exam** and either paste the questions, upload a Word/PDF/photos, or start empty. The AI arranges them; anything it had to work out itself is marked **Check answer**. Fix, set the window and mode, then **Save & publish**.
3. From a Google Form: put **exam-form-apps-script.gs** in the Form (⋮ → Script editor), add Script Properties `SECRET` (same as SHEETS_SYNC_SECRET) and `COURSE`, then run **sendToWebsite**. It arrives as a Draft.
4. Supervised exams: announce the **hall code** in church. Students open the exam from their portal.
5. Afterwards: **Results & marking** → ✨ Suggest marks (AI) → check each script → **Release results**.

## On Sunday

- Go live on YouTube as usual (from 7:45 AM). The website notices within a minute and switches the player to the live video. No link to paste.
- The media team opens **/live/admin/** and signs in: every message appears there, with **Hide** and a box to reply as "Dayspring Media" (shown with a Host badge).
- Prayer requests and salvation responses arrive in the Sheet and in the church inbox.

## Sermon pages

- New YouTube uploads appear on **/sermons/** each time the site is rebuilt (any deploy). To refresh daily on its own, add a Vercel Deploy Hook and call it from a free cron (e.g. cron-job.org).
- Add a speaker name or short summary, or hide a broken upload: `src/data/sermon-notes.ts`.
- Add a sermon discussion guide: `src/data/discussions.ts` (the "How to Be Led by God" one is a sample to replace).
