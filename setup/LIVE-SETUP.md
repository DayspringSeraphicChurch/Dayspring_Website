# Live page setup (all free)

The live page works without any of this; chat runs in "preview" mode and forms don't send.
These three steps switch them on. About 20 minutes, done once, signed in as the church Gmail.

## 1. Chat: Supabase (free plan, up to 200 people chatting at once)

1. Create a free account at supabase.com, then **New project** (region: closest available, e.g. Frankfurt or London).
2. **SQL Editor → New query**, paste all of `setup/supabase-chat.sql`, then **Run**.
3. **Authentication → Users → Add user**: an email and password for the media team (one per person if you like).
4. Copy that user's **ID**, then in **SQL Editor** run:
   `insert into public.chat_admins (user_id) values ('PASTE-THE-ID-HERE');`
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key.

The free project pauses after 7 days with no activity. Weekly services keep it awake; if it ever pauses, press **Restore** in Supabase.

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

Then **Deployments → Redeploy**.

## On Sunday

- Go live on YouTube as usual (from 7:45 AM). The website notices within a minute and switches the player to the live video. No link to paste.
- The media team opens **/live/admin/** and signs in: every message appears there, with **Hide** and a box to reply as "Dayspring Media" (shown with a Host badge).
- Prayer requests and salvation responses arrive in the Sheet and in the church inbox.

## Sermon pages

- New YouTube uploads appear on **/sermons/** each time the site is rebuilt (any deploy). To refresh daily on its own, add a Vercel Deploy Hook and call it from a free cron (e.g. cron-job.org).
- Add a speaker name or short summary, or hide a broken upload: `src/data/sermon-notes.ts`.
- Add a sermon discussion guide: `src/data/discussions.ts` (the "How to Be Led by God" one is a sample to replace).
