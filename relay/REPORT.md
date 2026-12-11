Reported: 2026-12-11 00:50 ET · dev f634c64 · main 79a8701 · re: incubate mode · prompt b4b0b5d

# Incubate mode until the App Store launch. On dev (f634c64)

Pushed to dev on Dan's yes (b5bdbde → f634c64). Main and prod are untouched. Harness and docs only: Jest 1618/1618 with events off and 1618/1618 with events on, run on the committed tree.

**The guard:** the latest relay report before this one was Dan's direct Remove restyle (`dfa2700`). The report before it (`a4a72cc`) closed the `81d72ec` round, push included, so I went ahead.

## What changed (one commit)
- **tier.js:** incubate mode is the default for any diff while `policy.mode` is "incubate", and `--close` forces close mode. It:
  - escalates to the full set on data, RLS or grants, auth, the sync / poll / offline queues, or anything bound for main (`--for-main`, or a `--branch` other than dev / exp/*), and prints why;
  - reads each changed code line, skipping comments. Writes (a write RPC, a table insert / update / delete) escalate. Reads (get_ / preview_ / search_ / list_) don't. The first dry run escalated on a comment, and on `81d72ec`'s new read-only Home RPC, so I narrowed it;
  - lists mapped walks that aren't on the Events build, with the command that runs them (`--no-jest`);
  - for an unmapped file, a lineRules hunk no rule matches, or global code, runs the build's smoke set and says to map it, instead of escalating.
- `--full`, `--quick` and `--events-round` plan exactly as before.
- **walkmap.json:** adds `policy.mode`, `policy.incubate` (the build and what counts as layout) and `policy.incubateEscalate` (files + lines). It also maps `lib/oneAdd.js` to `landscape-tip`. That's where the tip's wording lives, and without it incubate would have missed the very walk that caught `81d72ec`'s "our" → "your" change.

## The new CLAUDE.md lines (verbatim)
> **Run policy — Incubate mode, in force until the App Store launch** (Dan 2026-12-10;
> `tools/harness/tier.js`, `walkmap.json` `policy.mode: "incubate"`). Prod users are my family and a few
> households: speed of learning beats catching every bug, as long as no one loses data or trust.
> - **Per prompt (dev):**
>   - Jest (both of the build's modes) + the walks `walkmap.json` maps to the change, on the build that matters
>     (Events while it has a flag, else One add). One view is enough unless the change is layout.
>     `node tier.js --base <rev> --head <rev> --run` plans it (incubate is the default) and prints any escalation.
>   - Push dev on my yes and report. Then my phone walk covers the look and feel.
>   - No preview reruns unless a mapped walk failed there.
> - **The full set** (every build, both views, then the preview) runs:
>   - nightly (a green nightly on the same dev head counts);
>   - before any promotion to main / prod, on the exact commit, plus the deployed-build checks;
>   - on "full test".
>   - The Events round's "once per round" sets fold into this.
> - **Escalate to the full set per prompt only for:** migrations or anything changing data, RLS or grants; auth;
>   the sync / poll / offline queues (`policy.shared`'s data paths, listed in `policy.incubateEscalate`); anything
>   bound for main. **Plain UI or copy changes in shared files don't escalate.**
> - **Reruns:** at most one labelled rerun. If it smells like the test machine (network stalls, TLS drops), note it
>   in the report and move on.
> - **Feature switches:** only for genuinely risky changes, not by default.
> - Docs-, tests- or harness-only changes: Jest only. Keep `walkmap.json` current: a new walk or a new file area is
>   mapped in the same round (an unmapped file runs the build's smoke set, and tier.js says to map it).
> - Every run that resets the harness houses holds the **house lock** first (a lease on dev,
>   `tools/harness/houselock.js`); a second runner waits, then refuses, naming the holder.
>
> **Always, in either mode:** migration read-backs and the grants rule; never a destructive data change without a
> backup path; ask before every push to main and every prod write; prod rollback = Vercel Instant Rollback; the
> relay report.
>
> **Scale mode — from the App Store launch** (not in force now). To switch: set `walkmap.json` `policy.mode` to
> `"scale"` and mark this block in force in place of Incubate mode. Quick and close modes, as written 2026-12-09 …

The old close-mode, Quick and Events round text follows word for word under that heading. Switching back takes two small edits: `policy.mode`, and which CLAUDE.md block is marked in force.

## Dry run on `b532853` (the `81d72ec` app commit)
| | Close mode (what ran) | Incubate |
|---|---|---|
| Jest | 2 modes × 3 builds | 2 modes (events off / on) |
| Events build | 9 walks, both views | the same 9 walks, both views (the countdown card is layout) |
| One-add build | 42 walks | 24 mapped walks, including `landscape-tip` |
| Flag-off build | 30 walks | none |
| Preview reruns | the event walks, both views | none |
| **Total walks** | **81** | **33** |

Across the last 16 dev commits:
- **Escalate:** `fd449d8` (the offline removal queue) and `a0c8b45` (a quantity-write RPC).
- **Mapped walks only:** UI and copy commits such as `78c92a5` and `3bbb712`.
- **Jest only:** harness and docs commits.
- **Unchanged:** `--full`, `--close`, `--events-round` and `--quick`.

## Estimated per-prompt test time
These are based on the timings measured on `c52f7c3` (close mode was ~75–90 min, the Events round ~30–35):
- **Docs or harness:** about 5 min (Jest).
- **Events-only UI, like the Remove restyle:** about 15–25 min. That's Jest, one local build and about 5 mapped walks, plus a few on one-add.
- **A large all-users change, like `b532853`:** about 35–40 min.
- **An escalated data change:** the same as close mode, ~75–90 min.

## One gap for Dan to rule on
Incubate counts on the nightly, but the nightly only runs exp/* previews (one-add) and dev's flag-off build. It never runs dev's Events or one-add sets. So today "a green nightly on the same dev head" covers only flag-off. The other two sets on dev will only run before a promotion or when Dan types "full test". I didn't change the nightly here, because it was outside this prompt's scope. Adding dev's Events and one-add sets to the nightly would close the gap.

Report and stop. No SESSION END.
