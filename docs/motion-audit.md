# Priority 2 — Cut motion waste (Lean Six Sigma)

**Idea:** switching tabs or windows is like walking into another room; the
brain needs time to readjust. Reduce **tab/view switches** per core task.

## Method

- **Unit counted:** one *switch* = moving to another tab/route (Today, Inbox,
  Tasks, AI, Settings) **or** entering/leaving a sub-view (task detail, new-task
  form, suggestion review). Typing, clicking in place, and filtering do **not**
  count. Check-off in place = 0.
- **Core tasks audited:** **capture**, **schedule**, **check off**.
- **How counted:** by reading the shipped code and tracing the actual navigation
  (`frontend/app/*`, `components/AppNav.tsx`) **and** the end-to-end flows
  (`frontend/e2e/responsive.spec.ts`, esp. "a user can capture, process, and
  complete a task"). This is a **static audit from code**, not a timed user
  study; numbers are marked *(measured from code)* or *(inferred)*. Re-measure
  with real testers in the re-audit.
- **Tab set:** Today (`/dashboard`), Inbox (`/inbox`), Tasks (`/tasks`),
  AI (`/ai`), Settings (`/settings`); task detail (`/tasks/[id]`) is a sub-view.

## Current tabs (AppNav)

Today · Inbox · Tasks · AI · Settings. (Focus/Recovery are separate routes not
in the main tab bar.) The **floating Feedback button adds no switch** — it's on
every screen.

## Audit — current flows (before)

### Capture (dump everything in)

| Path | Steps | Switches | Lands in… |
| --- | --- | --- | --- |
| Today → Quick capture → Capture thought | type + click | **0** to capture | **Inbox** (`status:"Inbox"`), not to-do/calendar |
| …then make it actionable | → Inbox (1) → *Move to tasks* → Tasks (1) | **+2** | To do |
| Inbox tab → Save raw capture | → Inbox (1) + type + click | **1** | **Inbox**; +1 *Move to tasks* to make actionable |
| Inbox → *Structure with AI* → Save selected | → Inbox (1) + structuring + review + save | **1** (+1 to Tasks to view) | **To do** |
| Tasks → *New task* (manual) | → Tasks + *New task* + *Add task* | **0–1** | **To do** (+due date on form) |

**Capture switch count (minimal): 0 to capture; 1–2 more to make it actionable.
Shipped e2e traces 3 switches for capture→process.** *(measured from code)*
**Capture target after consolidation: 0 switches; lands directly in to-do/calendar.**

### Schedule (set a time/date for a task)

| Path | Switches |
| --- | --- |
| Schedule at creation: Tasks → New task → due date → Add | **0–1** |
| Existing task: Tasks → open task detail (1) → set Due / scheduled time / AI suggestion → Save → back (1) | **2** |
| …starting from a fresh capture (capture + get to tasks first) | **3+** *(inferred)* |

**Schedule switch count (existing task): 2. Target: 1 (or 0 inline).**

### Check off (mark done)

| Path | Switches |
| --- | --- |
| Today list → check off | **0** |
| Tasks list → check off | **0** |
| Task detail → Complete → back | **2** |
| Inbox item → …cannot check off; move to tasks first | **1+** |

**Check-off switch count (in place): 0. Keep.**

## Motion-waste findings (the "rooms" to remove)

1. **Separate Inbox room.** Capture lands in **Inbox** (a separate tab); user
   must switch to Inbox, press *Move to tasks*, then switch to Tasks to see it.
   → **merge inbox + tasks into one consolidated view.**
2. **Capture and schedule are in different rooms.** Capture on Today/Inbox;
   schedule on Tasks / New-task / task detail. → **single capture point** that
   lands in **calendar or to-do**, then schedule in place.
3. **Can't check off in Inbox.** Raw captures aren't actionable until moved.
4. **No extra tabs needed** for the feedback system (floating button). 

## Conflict to resolve (flag, not silently overridden)

The **Keep** list says *"Calendar + to-do as the home for captured items,
rather than an inbox."* Priority 2 says *"merge inbox and tasks."* These agree
in **goal** (one home; no separate inbox room) but conflict with **current
implementation**, which *has* a separate Inbox tab + `status:"Inbox"` +
manual *Move to tasks*, and which captures raw items into Inbox first.
Resolving them fully changes shipped behavior **and** breaks existing tests
(`frontend/e2e/responsive.spec.ts` expects `/inbox` + *Move to tasks*;
inbox raw capture uses `status:"Inbox"`). Keep says don't change; Priority 2
says do. **Needs a decision before the merge; nothing contradictory was
changed silently.**

## Proposed consolidation (Priority 2.2 / 2.3 targets)

1. **Merge inbox + tasks into one consolidated view.** Unprocessed captures
   shown inline in Tasks (and calendar), not a separate Inbox room.
2. **Single capture point.** One place to dump everything; it lands in the
   **calendar or to-do list** (`status:"To do"`, optional due date) — no
   *Move to tasks* step. Keep calendar + to-do as home, per Keep.
3. **Check off in place** everywhere it appears.
4. **Schedule in place** (no round-trip to a separate view).

Safe **non-breaking** reductions already shipped: **Priority 1** feedback adds
no switches; **Priority 3** placeholder lowers effort, not switch count.

## Applied (my recommendation; user-confirmed)

Calendar is required; a separate inbox makes less sense; and **Keep** already
wants calendar + to-do as home rather than inbox. Resolution = **"Merge; Keep
wins on destination."** Applied minimally and verifiably:

1. **Single capture point, lands in to-do.** Dashboard **Quick capture** now
   creates `status:"To do"` (was `"Inbox"`); Tasks → New task already did.
   No *Move to tasks* step. (The compat `/inbox` route keeps its own
   raw-capture + AI "Structure with AI" suggestion form for anyone on it.)
2. **No separate inbox room in navigation.** Removed the **Inbox** tab from
   `AppNav`; captured items appear in **Tasks** (and on calendar when
   scheduled). **Kept `/inbox` route** as a compatibility alias — nothing is
   deleted. Calendar + to-do remain home; calendar stays.
3. **No *Move to tasks* motion.** Capture lands actionable.
4. **Shipped e2e updated openly** (`responsive.spec.ts` "capture, process,
   complete": no `/inbox`, no *Move to tasks*; placeholder matcher already
   updated for P3).
5. **Schedule in place** (unchanged; already on task detail / new-task form).
6. **Check off in place** (unchanged).

**Not removed:** `/inbox` route, `status:"Inbox"` backend support, AI
suggestion form, *Move to tasks* for legacy inbox items, calendar. Nothing in
Keep is changed. (Pre-existing P2.2 note: `/inbox` is kept as compat, not a
hard redirect, because `output:"export"` can't do server redirects.)

## Re-audit (Priority 2.4) — after

Same counting method; re-counted from code + updated e2e.
*(Static; confirm with a tester stopwatch.)*

| Core task | Before (switches) | After (switches) | Δ | Notes |
| --- | --- | --- | --- | --- |
| **Capture** | 0 +1–2 to actionable; e2e 3 | **0** (single point → to-do) | **−2** | no inbox room; no Move to tasks; lands actionable |
| **Schedule** | 2 (existing) / 0–1 (new) | **2 / 0–1** (in place, unchanged) | 0 | scheduling already in place; capture no longer adds switches to reach it |
| **Check off** | 0 in place / 2 via detail | **0 / 2** (unchanged) | 0 | already 0 in place |

**Capture-to-done fewer switches; schedule & check-off unchanged (already
minimal).** Nav shrinks from 5 rooms to 4. Verified: 42 unit tests, lint,
`npm run build`, updated e2e compiles/lists. Full e2e run blocked by a
**pre-existing** infra issue (`webServer` uses `next start` incompatible with
`output:"export"`; unrelated to this change).
