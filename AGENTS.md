> [!IMPORTANT]
> Avoid rewriting published git history. Keep the current branch in a working state.

## Project infrastructure

The owner has moved to a standalone Supabase project and no longer has access to Lovable. Database changes should be reviewed, tested, and applied to the connected Supabase project; keep a reproducible SQL artifact under `setup/`. Do not assume Lovable access.

## Other safeguards

Follow the safeguards below for generated files, integrations, and secrets.

- **Database.** Do not hand-edit `supabase/migrations/` or `drizzle/`; use the connected Supabase migration workflow and keep SQL artifacts under `setup/`.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI and connectors.** Keep credentials and model calls server-side; use the project's configured gateways and connected services.
- **Secrets.** Use the connected infrastructure's secret management. Do not put secret values in the repo.

- ITLand uses a single shared workspace provider for session-scoped school data and a clearly labelled demo fallback when signed out; privileged workflows always use protected server functions and database RPCs so preview interactions never bypass RLS.
- Family edits use a protected server function and an atomic teacher-only RPC, so parent details and child connections cannot partially save or duplicate records.
- Family invitations store only token hashes; authenticated RPCs enforce teacher creation, matching confirmed email, expiry, one-time acceptance, and exactly one linked parent or student record.
- Signed-in family screens share workspace learning records and the family-learning view; demo content stays behind the signed-out fallback to avoid presenting invented progress as live data.
- Learning submissions, report publication, and payment/package creation use authenticated RPCs with atomic writes and retry identifiers where needed; this prevents partial saves and duplicate balances.
- Student detail tabs and teacher summaries derive their figures from shared workspace records; currency totals stay separate and report cycles count only conducted lessons.
- The students parent route renders an Outlet for detail URLs; otherwise the list hides the matched student detail page.
- Recurring schedules use versioned local-time slots with logical identities and a rolling 120-day occurrence horizon; database jobs extend the horizon, and slot/date uniqueness plus a shared booking lock prevent duplicates and collisions.
- Recurrence edits preserve historical records and individual exceptions; PostgreSQL resolves ambiguous DST times to standard time and nonexistent times are rejected or flagged rather than silently shifted.
- In-app reminder timings belong to each account and deduplicate by recipient, lesson, scheduled timestamp, and timing; SQL jobs own time-based notification creation.
- PDF downloads use browser-loaded pdfmake with bundled fonts and only workspace records already accessible under RLS; analytics keeps currencies separate and distinguishes current cohort status from historical attendance.
- Direct reads of teacher availability tables are teacher-only; families obtain bookable times through the authorized lesson-slot RPC so private exception notes and blocked-period reasons stay hidden.
- Messaging uses separate student-scoped teacher–parent and teacher–student conversations; trusted RPCs validate the exact linked participant, and message retries retain their identifiers to prevent duplicate sends.
- Telegram credentials stay server-only; delivery uses the connector gateway and durable notification mapping, and incoming replies require a verified webhook secret and a connected private teacher chat before posting.

- Hub interactions use authenticated RPCs: only linked students may interact with public projects; teachers can moderate comments, including after a project becomes private.

- Python project code is untrusted. Execute it only in the opaque-origin, network-blocked disposable worker sandbox; never pass session credentials or workspace records to it.
- Assessment answer keys and teacher solutions must never be bundled into student code or committed from the local `preview/` draft into this public repository. The assessment schema uses teacher-supplied private keys and server-side scoring. Result emails are queued separately, require verified recipient addresses, and must never expose scores or student details in the message.
