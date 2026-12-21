# عاداتي – Daily Habits Tracker

Arabic (RTL) habit tracker: HTML/CSS/JS, Supabase (Auth, Postgres, Realtime), offline-first PWA on Netlify.

## Upgrade an existing deployment (in this order)
1. **Back up first:** in the old app press «نسخ احتياطي» and save the text.
2. Supabase → SQL Editor → paste `migration-v2.sql` → Run. It drops nothing and can be re-run.
3. Deploy the whole folder to Netlify (app.netlify.com → your site → Deploys → drag the folder).
4. Supabase → Authentication → URL Configuration: set **Site URL** and add the same URL to **Redirect URLs** (needed for password reset).
5. Refresh the app on every device. If someone used the old version meanwhile, run step 2 again.

New project: run `supabase.sql`, then `migration-v2.sql`, then put your URL and publishable key in `config.js`.
No environment variables. Never put a `service_role` / secret key in frontend code.

## How sync works
- Each edit is saved locally, queued, then uploaded; failures retry with backoff.
- One row per habit per day. The server numbers each revision; a write based on an old revision is skipped, so the first upload wins. A delete beats an edit. The losing edit is kept locally in `conflicts`.
- Deleting is a soft delete: history stays in the database but is hidden.
- Each account has its own local cache; old `localStorage` data is imported into one account only.

## Tests
`node --test tests/*.test.js` and `python3 tests/smoke.py` (needs Playwright).
`tests/sql-test.sql` is for a disposable local Postgres only.

## Not tested yet (check after deploying)
- [ ] Sign up, login, logout, session persistence, password reset on real Supabase
- [ ] Add / edit / complete / delete between two real devices, including Realtime
- [ ] Offline edit on a phone, then reconnect
- [ ] Two accounts cannot see each other's data
- [ ] Charts, PWA install, visual check on phone and desktop

## Known limitations
- Conflicts are resolved in the sync panel (tap the status pill); they are stored per device, last 50.
- After the migration the old app can no longer update existing rows, so deploy right away.
- An old cache on a second device may bring back habits or checks removed in the old version.
- Changing a habit's days recalculates its past statistics.
- Offline start needs one earlier online visit that finished installing the service worker.
