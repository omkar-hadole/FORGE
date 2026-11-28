# FORGE

A mobile-first personal training journal. The Next.js, TypeScript and Tailwind app runs on localhost with all fonts, icons and artwork bundled locally. IndexedDB holds the journal in the current browser profile.

## Run locally

Use Node 24 and npm. Run `npm ci` after a fresh checkout. For development, run `npm run dev`. For the installable, offline-enabled version, run `npm run build` and then `npm start`. Open http://localhost:3000 and let the first online load finish before going offline. Keep using the same origin and browser profile to access the same journal. Clearing site data removes local records. Settings includes a JSON export.

## Demo journal

Open /demo or choose “Explore demo journal” in Settings. The demo opens on the current week’s Friday with set logging enabled. Six weeks of fictional sessions, check-ins and weigh-ins populate the standard screens on first use. Demo edits persist in a separate IndexedDB record. “My journal” returns to your personal log.

## Starting plan

The initial schedule was transcribed from the five recurring 18:15–19:30 workout entries in the user's calendar for November 2026. It is an editable local copy. No calendar account is accessed by the application.

| Day | Session |
| --- | --- |
| Monday | Upper A + Biceps |
| Tuesday | Lower A + Abs |
| Wednesday | Upper B + Triceps |
| Thursday | Rest |
| Friday | Lower B + Cable Abs |
| Saturday | Upper C + Arms & Forearms |
| Sunday | Rest |

Exercise order, set counts, rep ranges and conditional alternatives come from those entries. Muscle groups are editable classifications for analytics. The rest timer defaults to 90 seconds. The journey counter starts on first use and can be changed in Settings. No prior completions or weights are assumed.

## Logging and calculations

- Pick a day in Training week or use the date arrows. Preview future sessions and log current or past sessions.
- Record kilograms and repetitions per set. Checking an exercise marks all its sets complete. Blank weights and reps stay blank. Workout completion requires every planned set.
- The previous result is the nearest earlier date with a completed set for that exercise. Records compare logged weight, using reps to break ties. Volume sums weight × reps for checked sets with entered values.
- Workout streaks count consecutive scheduled sessions. Rest days are skipped, and the current day stays open until midnight. Creatine, protein and other habits are daily, including rest days.
- Plan edits apply to the selected weekday from the selected date. A session keeps a snapshot when its first entry is recorded. Existing records can still be corrected.
- Monday reviews summarize the previous complete calendar week. All current insights are calculated locally.

## Sign-in

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` and rebuild to enable sign-in. Manage email/password accounts in Supabase **Authentication → Users**. FORGE signs in existing accounts.

**Continue on this device** opens the journal that existed before sign-in. The demo uses its own sample records.

## Supabase journal data

Run `supabase/migrations/20261127000300_forge_journals.sql` once in the Supabase SQL Editor. Signed-in journals save automatically to the account's private `forge_journals` row. The `forge_daily_log` view shows dates, creatine and protein check-ins, body weight, and workout sets in the Table Editor. FORGE computes streaks from the dated entries.

FORGE keeps local entries available while offline and retries saving when the connection returns. Use **Settings → Import device journal** after sign-in to add entries previously saved through **Continue on this device**.

## Integration roadmap and cost boundary


Gemini and hosting variables in `.env.example` are reserved for future integrations.

1. Extend local analytics with strength trends, progression suggestions, achievement history, measurements, private progress photos and comparisons.
2. Add server-only Gemini free-tier weekly commentary and monthly reports on opt-in summary statistics. Cache one report per user and period. Preserve the statistical review on quota or service failure.
3. Optional personal hosting on Vercel Hobby, a Monday report job and calendar integration. Verify free-tier eligibility and quotas before connecting. Keep paid billing disabled. No accounts or deployments are provisioned by this project.

Never expose Gemini, Supabase secret keys or the cron secret through public environment variables.

## Checks

`npm test` covers date boundaries, rest-day streak rules, habit streaks, previous performance, completed-set volume and dated schedule changes. `npm run typecheck` checks TypeScript. The production build generates a service worker scoped to this app and a per-build offline asset cache.

## Device notifications

Use **Settings → Notifications → Enable** in your personal journal. Each browser installation has its own preferences. The demo includes an interactive sample for each notification. Notification buttons depend on the operating system. Tapping the notification opens its controls in FORGE.

The gym reminder follows the editable training schedule in the device's time zone. Creatine and protein buttons record dated check-ins in the same offline journal as Today. Weigh-in reminders open the weight form. Rest notifications preserve the deadline across navigation and reloads. Delivery time depends on the network and the phone's notification settings.

### Local sender

Use Node 22.13 or later. The Next.js server runs the scheduler and generates its Web Push keys automatically. Its private SQLite queue and keys live in the ignored `.forge-push/` directory. Keep the server running and the computer awake for background delivery. Use localhost for desktop testing and an HTTPS origin reachable from the phone for mobile use. On iPhone, add the app to the Home Screen before enabling notifications.

### Vercel Hobby and Supabase

1. Generate a VAPID key pair once with `npx web-push generate-vapid-keys`. Put both keys, a contact URI in `VAPID_SUBJECT`, the Supabase server secret, and a high-entropy `CRON_SECRET` in the server environment. Keep the same keys across deployments.
2. Apply `supabase/migrations/20261127000400_forge_push.sql` to the project. In Supabase Vault, set `forge_app_url` to the HTTPS origin and `forge_cron_secret` to the same cron secret. Run the app on Node 22.13 or later.
3. The database checks for due reminders and calls the private dispatcher only when delivery is due. Browser push endpoints and scheduling details stay in the server-only table. The client sends the information needed for scheduling, including the weekly plan, reminder times, and whether today's entries are already logged. Signing out detaches that device.

Hosted enrollment requires a signed-in FORGE account. Localhost supports device-only journals as well. The local and hosted senders use the same scheduling code. The hosted setup uses Supabase Cron and Web Push without a paid notification provider.
