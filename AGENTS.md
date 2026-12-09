<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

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
