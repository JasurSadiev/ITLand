# ITLand

ITLand is a TanStack Start application. Its source was restored from the project ZIP; the ZIP's `.env` was not unpacked. **The tracked ZIP itself contains an environment file**: review it before sharing the repository and rotate any exposed secrets. Never commit credentials or environment files.

## Development

Install Node.js and Bun:

```sh
bun install --frozen-lockfile
bun run dev
bun run test
bun run build
```

The build is configured for Vercel. It still uses the existing `@lovable.dev/vite-tanstack-config` build package and generated Supabase integration files, but Telegram and Google authentication no longer call Lovable's connector or auth services. The original Lovable-managed database migrations and generated integration files have not been changed.

## Existing database: verify first

The repository contains a Supabase project reference and migrations, but does not prove the database is accessible, current, or independent of Lovable. Before deploying, confirm you can manage the existing project in Supabase and obtain its project URL, publishable key, and **server-only** service-role/secret key. A Lovable-hosted database may not provide direct Supabase dashboard access. If it cannot be accessed independently, a database migration will be necessary; don't overwrite existing data.

Check that all application migrations, including messaging migrations `0013` and `0014`, and their triggers, RPCs, RLS policies, `pg_net`, and scheduled jobs are actually installed. Back up the database before making changes. These managed migrations are not edited by this repository. In particular, the archived dispatcher migration contains an old Lovable development URL. If the dispatcher is enabled, disable it securely in the database before switching deployments; the app's **Configure bot** action will set the new endpoint and re-enable it. Test access with linked teacher, parent, and student accounts. No live database has been verified from this environment.

## Vercel environment variables

In Vercel, use Node.js 22, set the install command to `bun install --frozen-lockfile` and the build command to `npm run build`. The build produces the Vercel Build Output API directory; Vercel applies the cron configuration from `vercel.json`. Set these variables in Vercel project settings, not in source code or chat. Deploy/redeploy after changing them. Values are not provided in this repository.

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Existing project URL, available to the browser at build time. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Existing project's public/publishable key, available to the browser at build time. |
| `SUPABASE_URL` | The same project URL for server functions. |
| `SUPABASE_PUBLISHABLE_KEY` | The same public/publishable key for authenticated server functions. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only service-role/secret key. Never use a `VITE_` prefix or expose it to users. |
| `PUBLIC_APP_URL` | Your production HTTPS origin, for example `https://school.example`, without a path or trailing query. Must be the real, reachable deployment URL. |
| `TELEGRAM_BOT_TOKEN` | Server-only bot token obtained from BotFather. |
| `TELEGRAM_WEBHOOK_SECRET` | Server-only random secret, 1–256 letters, digits, `_` or `-`. Use a long random value. |
| `CRON_SECRET` | Independent long random server-only secret used by Vercel to authenticate scheduled retries. |

Use Vercel's sensitive environment variable settings for secrets. Configure Supabase Auth's Site URL and allowed redirect URLs for the deployed origin, including `/reset-password`, and configure Google in Supabase if Google sign-in is needed. Lovable sign-in is no longer offered; confirm any existing Google users can sign in to their existing Supabase accounts before switching.

## Telegram setup and verification

1. Deploy the application with the settings above. The existing bot-token field in the app is a disabled placeholder: secrets belong in Vercel, not that form.
2. Sign in as a teacher, open **Settings → Telegram notifications**, and click **Configure bot**. The server verifies the teacher role, disables any old dispatcher target, registers the Telegram webhook with the configured secret, points the dispatcher at the new production origin, and enables it. On failure the dispatcher stays disabled; fix the settings and try again.
3. Send `/start` to the bot in a private Telegram chat. Enter the numeric chat ID returned by the bot in Settings and save it.
4. From a linked parent or student account, send a message to the teacher. Verify the in-app notification and Telegram message, then use Telegram's **Reply** action on the new-message notification. Confirm that the reply appears in the correct private conversation. Also test another teacher notification.

This sends via Telegram's Bot API directly. Only notifications created after the dispatcher is enabled and the teacher's chat is connected are queued. Notifications can contain private student information. Webhook registration, database access, and real Telegram delivery have not been tested in this environment.

The database trigger requests immediate delivery, and `vercel.json` defines a daily scheduled retry for pending deliveries (Vercel Hobby schedules may only run daily). Verify the cron is present and running in the Vercel dashboard and that `CRON_SECRET` is configured. Each invocation processes at most 10 deliveries; on larger backlogs, or if messages need faster retries, a more frequent secure scheduler or a redesigned queue is required. Delivery is not exactly-once: failures after Telegram accepts a message can cause duplicates. Monitor the queue and never rely on it as the sole critical notification channel.

## Private messaging

Teachers communicate in separate student-specific teacher–parent and teacher–student conversations. Family accounts must be linked to the relevant record. The database checks access on reads and sends; signed-out visitors are prompted to sign in; school records are loaded from Supabase. The existing history RPC paginates by timestamp only, so messages sharing a timestamp at a page boundary could be omitted. Fixing that requires a database schema/RPC change, which has not been made here.

For a new empty database, `setup/itland-install.sql` intentionally omits the original foundation migration’s sample school records and working hours. It must never be rerun against an installed project. The original managed migrations remain unchanged and their foundation migration still contains sample seeds, so do not replay them on the installed database.

### Parent lesson reminder emails

Email reminders are separate from in-app reminders. The teacher records each parent's agreement on the Parents page; consent applies only to that saved email address and must be recorded again if it changes. Eligible upcoming lessons are scheduled for 24 hours and 1 hour beforehand. The parent's profile timezone is used when available, otherwise the student's timezone; an invalid timezone falls back to UTC.

The server uses the sensitive production `RESEND_API_KEY` and the verified `mail.my-itland.com` sending domain. `setup/email-reminders.sql` documents the separately installed database objects and scheduler; it is for a fresh installation only and must not be rerun on an already configured database. The dispatcher starts **disabled**. On the Parents page, the teacher can send a test to the verified administrator sign-in email, then enable or pause delivery. Enable it only after the deployment, protected scheduler endpoint, and a real test email have been verified. The scheduler checks once a minute, and catches reminders due in the preceding 15 minutes. It skips cancelled or changed lessons and unconsented or changed addresses; delivery claims and Resend idempotency keys limit duplicates, but cannot eliminate every race around cancellation or provider failures. Pausing stops new claims and is checked before each send, but a request already in flight may still be delivered. Provider acceptance is not proof of delivery. Check provider logs for bounces and monitor scheduler failures and API quotas.

### Family invitations and username sign-in

Keep public signup disabled. Teachers invite parents from the parent record using their real recovery email. Once the parent has accepted, connect each student to that parent and invite the student from the student record. A verification code is emailed to the parent; invitees choose their own unique username and password. Codes and links stop working after 15 minutes or five failed code attempts. The teacher can create a replacement; email provider acceptance does not prove delivery. Existing accounts and legacy email invitations remain supported through email sign-in and the old invitation flow. Already connected records are not automatically converted.

Both new parent and student usernames use a non-deliverable `@students.itland.invalid` Supabase Auth identifier internally, not an actual mailbox. Username password recovery goes to the parent's verified email. A linked parent can also manage a student's login from the parent cabinet. Recovery links expire after 15 minutes, are one-use and are checked against current family connections; requesting a new one invalidates the previous one for that account. Request responses do not reveal account existence and are rate-limited. The server does not email passwords. An interrupted initial setup can reserve a username; ask the teacher for a new invitation and choose a different username if it cannot be retried. Existing access tokens may remain valid until expiry after a password change.

On a fresh installation, review and apply `setup/student-username-accounts.sql`, followed by `setup/family-username-invitations.sql`, once each after the base schema; never rerun on an upgraded database. The production project uses the corresponding separately installed objects; do not rerun this file there. Configure `PUBLIC_APP_URL`, the sensitive service-role key and `RESEND_API_KEY` on the server. Do not log or share private tokens or verification codes. The automated tests exercise database behavior in isolated PGlite and mock UI/delivery; they are not a live end-to-end test. Before inviting real families, verify both roles, legacy links, delivery, incorrect codes, expiration, recovery, failed provisioning, and isolation between siblings and unrelated families against the deployed Auth and email services.
