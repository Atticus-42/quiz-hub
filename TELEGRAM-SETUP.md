# Daily Telegram schedule

The workflow `.github/workflows/telegram-schedule.yml` targets **19:00 Asia/Manila daily** (11:00 UTC). GitHub Actions may delay or miss scheduled runs; delivery at exactly 19:00 is not guaranteed. Scheduled workflows in public repositories can be disabled after 60 days without activity. No paid service is required.

Automatic posts are permitted **only during 19:00–19:00:59 Asia/Manila**. The sender checks the time at startup and again before each Telegram request, including a migration retry. Late scheduled runs are skipped, never caught up in the morning. There are no backup scheduled times. A GitHub delay may therefore mean no post that day. Cached delivery state still skips completed posts; do not clear it to force a resend after uncertain delivery. Explicitly requested manual sends are exempt from this automatic time window.

## Connect the bot once

1. In Telegram, open the verified [@BotFather](https://t.me/BotFather), send `/newbot`, and complete its name/username steps. Keep the token private.
2. Add your bot to the class group and allow it to send messages. It does not need administrator rights unless the group's restrictions require them.
3. Open [this repository's Actions secrets](https://github.com/Atticus-42/quiz-hub/settings/secrets/actions). Add `TELEGRAM_BOT_TOKEN` with the token and `TELEGRAM_CHAT_ID` with the group's negative numeric ID. Never put the token in the website, a commit, or a message to the group.
4. If posting to a particular group topic, also add `TELEGRAM_TOPIC_ID`. Otherwise omit it.
5. Open [Actions](https://github.com/Atticus-42/quiz-hub/actions), select **Tomorrow's schedule to Telegram**, and run it with **Preview tomorrow's post without sending it** checked. Review the preview.
6. Run it again with preview unchecked to verify one real group post. Once credentials are present, the daily workflow sends automatically. Do not manually resend if a network timeout leaves delivery uncertain; inspect the group first.

For a private group's chat ID, add the bot and send a command addressed to it in the group (for example `/schedule@YourBotUsername`). Telegram's `getUpdates` API returns the message's `chat.id`. Obtain this privately using the bot token; do not paste a token-bearing URL into public chats. Bots using an existing webhook require a different lookup; do not remove another integration's webhook.

## What it sends

- Tomorrow's date is calculated in Asia/Manila.
- Mess periods include their date-matched menus from the 05–11 October workbook, with its price/supply change notice. Source wording, including “Non” entries, is preserved.
- For an explicitly requested manual post of today's uploaded schedule, set `schedule_date` to its YYYY-MM-DD date. Leave it blank for normal tomorrow posts. Manual-date posts have separate duplicate tracking and do not change the nightly 19:00 schedule.
- A Training Directorate button links directly to the class page's directorate section.
- Every activity includes time, instructor, venue and uniform when provided, plus a direct link to that selected day.
- Uses Telegram's Rich Messages API with explicit text segments: a native heading, dividers, bold times/activity titles and uniforms, and an italic footer. Instructor/venue details and notes are italic for clear secondary emphasis. Literal blank lines separate activities. All activities stay visible in chronological order; no emojis, spoilers or collapsed sections. Full Schedule and Practice Quizzes buttons appear below the last part. Font weight varies by Telegram client, but every style is explicitly specified in the payload.
- It reads `data/schedule.json` checked out from `main`, so future updates use the same data as the website.
- If tomorrow is missing, it sends a short notice that the schedule has not been uploaded. It never silently sends an old week's activities.
- On such a night it also lists the website activities that cover the date (`data/schedule-activities.json`) and adds the Daily Stoic Reflection (`data/stoic.json`). The build writes the finished blocks per date to `schedule/no-timetable.json`.
- The automatic 19:00 post is sent by the Cloudflare Worker `quiz-hub` (cron 11:00 UTC), whose source is kept only in the Cloudflare dashboard. Since 30 November 2026 (version `b3f78597`, replacing `dd4d4909`) its `ScheduleSender.run` fetches `schedule/no-timetable.json` when the date has no timetable, and keeps the plain notice if the fetch fails. To undo, roll back to `dd4d4909` under Deployments.
- After the course (from 17 December 2026; version `c3572740`, deployed 11 December 2026, replacing `b3f78597`) MAJ WINTERS posts only the Daily Stoic. On a night with no timetable, after 16 December, `ScheduleSender.run` fetches `schedule/daily-stoic.json`. It picks the entry for the date by days since `epoch`, and swaps the notice for the "Daily Stoic Reflection" heading and that entry. If the feed is missing or malformed it sends nothing that night (`no-stoic`). `scheduleButtons` then shows only "Practice Quizzes" and "Bandwidth Brothers" (the class page). To undo, roll back to `b3f78597` under Deployments.
- The live Worker refuses to read more than 262,144 bytes of `schedule/daily-stoic.json`. The first feed was 500,987 bytes, so by simulation the bot posted nothing (`no-stoic`) from the evening of 16 December until this was found on 24 December 2026. The build now keeps the feed under 250,000 bytes: it starts at `FEED_START` in `scripts/stoic.mjs` (24 December 2026) and holds 181 nights, to 22 June 2027, then repeats. No Worker change was needed. To renew it, move `FEED_START` forward, rebuild and push.
- The Daily Stoic shows the date it is sent. Until 25 December 2026 it showed the next day, a leftover from "Tomorrow's Schedule". The sender still uses the next day to pick the reflection, so no night repeats and the home page's "Last night" panel shows the same one.
- Long schedules are divided between complete entries into rich messages (below Telegram's 32768-character limit). An individual oversized entry fails safely instead of truncating it. Saved state prevents ordinary same-day reruns from duplicating posts, including already successful parts of a split message. This protection depends on GitHub's cache being retained; it is not an exactly-once delivery guarantee.
- Credentials and the group ID stay in repository secrets. The sender only logs the date and delivery result. Public workflow previews contain only the already-public timetable.

Local preview: `node scripts/telegram-schedule.mjs --preview` (prints the structured rich JSON payload, without sending).

Tests: `node --test scripts/test/telegram-schedule.test.mjs`

To stop posts, disable the workflow in GitHub Actions or remove its bot token secret.

## Asking MAJ WINTERS (December 2026)

- The build writes what the bot knows to `mentor/`: `mentor/index.json` (which page uses which words) and one `mentor/<page>.json` per page. The text comes from the reviewer lessons, the How To guides, LOS Radios and Codes & Ciphers (`scripts/mentor.mjs`), plus the extra notes in `data/mentor/` (LOS Radios verdicts and radio catalog, cipher systems). The Worker reads these files from `main`, so a lesson change reaches the bot within about an hour of a push. No Worker change is needed.
- The class roster, gallery, scores, graded-exam questions and Unit Organization are never written there. `scripts/test/mentor.test.mjs` checks this.
- For each question the Worker picks up to three pages, sends them to `gemini-4-hydrogen`, and falls back to the model in `GEMINI_MODEL` if that one is limited or unavailable. Both are on Google's free tier.
- It reads photos and voice messages (5 MB) and PDF, Word, Excel, PowerPoint and text files (10 MB), sent with a question or in the message being replied to.
- For a voice message, or a file whose question matches no page, the light model first says what is in it, so the right lesson can be found.
- Cipher answers come from the site's own `src/cipher/engine.mjs`, copied into the Worker. If that file changes, the Worker must be rebuilt.
- Pictures come from Wikipedia and Wikimedia Commons (free licences only). A second check by Gemini must agree that the picture shows the subject, and the credit is in the caption. If anything fails, only the written answer is sent.
- Limits: 20 questions per person and 100 in total each day, ten seconds apart. The last eight exchanges are kept for up to three days.
- Live since 26 December 2026 as Worker version `5183bafc`. To undo, roll back under Deployments to `551effaa` (the same bot with the wrong Daily Stoic date), `aede5f06` (the first version of this upgrade) or `c3572740` (the bot before it).
