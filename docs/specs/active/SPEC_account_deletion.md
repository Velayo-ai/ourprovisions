# SPEC_account_deletion.md — Delete my account, and hand over a place

**Status:** Approved in design (Dan, 2026-12-21). Not built. Build it on its own prompt, after the budget line.
**Scope:** OurProvisions, web first; the native app uses the same screens and the same server call.
**Touches:** one migration (next free number, 102 today), one new Edge Function, two client flows (delete, hand over). **Prod write path, irreversible.** Scale-mode care: full proofs, Dan's go at each prod step.
**Governs:** D2 in `SPEC_velayo_web_privacy_support` and section 08 of the live policy (velayo.ai/privacy, 2026-12-21).
**Mockup:** Design canvas "OurProvisions — delete account" (https://claude.ai/artifact/EeV3pWBtkrUeg4aptWbArh, private to Dan).

## Why

1. Apple requires apps with sign-up to let people start account deletion in the app, easy to find, without a call or an email. Switching an account off isn't enough.
2. The live policy already promises it "from inside the app". Until it ships, the email route (privacy@) is the only one, and it's manual.

## What the code says today (dev `8ee7e85`)

- **Nothing deletes an account.** `users.deleted_at` has no writer. `is_member_of` already refuses a closed user, so setting it cuts all household access at once.
- **An owner can't leave a place** (`leave_household` refuses) and **nothing transfers ownership.** Without a transfer, deleting a creator would strand or destroy a shared household.
- **`delete_household` only soft-deletes.** Rows and photos stay in the database, so it does not meet "the household is deleted with you".
- **`users.email` is unique.** Unless it's replaced, the same person could never sign up again.
- **`bootstrap_new_user` creates a user for any valid sign-in.** An open tab with a live token could re-create the account seconds after it's deleted.
- **Several tables require a user id** (`list_item_events`, `shopping_sessions`, `asks`, `meal_photos`, `household_item_photos` …), so the `users` row can't simply be removed.
- **ARCHITECTURE records prod as Supabase Free with no backups** (noted 2026-07-15; recheck). See A9.

## Decisions

**A1. Where.** Profile sheet, under Sign out: **Delete account**. Sign out stops being red (it's harmless); only Delete account is.

**A2. Three steps.**
1. **What goes, what stays** (screen 2): built from a server preview, never guessed by the client. Every place the person is in gets a line with its real outcome (A4).
2. **Make sure it's you** (screen 3): a code to **a way in they already have**: their phone or their email. If they have both, they pick. If they have neither (Google or Apple only), they sign in with that again. All through Clerk's reverification. *(Changed 2026-12-23: `SPEC_welcome_and_sign_in` lets people join by phone with no email.)* This stops a child or a borrowed phone. Apple allows this kind of check.
3. **Delete my account.** Then sign out and show screen 4. No survey, no "are you sure" loop, no offer to stay.

**A3. It's immediate.** No waiting period. Personal details are gone when screen 4 shows; photos and deleted places' rows are purged in the same run, or by the daily job within a day if something fails.

**A4. Each place's outcome.** "Others" = other live members with open accounts.

| Place | Others? | Outcome |
|---|---|---|
| Home, they're a member | yes | They leave. The place carries on. |
| Home, they're the owner | yes | **The member who joined earliest becomes the owner** (role `owner`, `households.created_by`), then they leave. |
| Home | none | Purged (A6) |
| Event hosted by a household that carries on, created by them | — | `created_by` moves to that household's owner |
| Event hosted by a household being purged | — | Purged with it |
| Standalone event, created by them | guests | The guest who joined earliest becomes its owner |
| Standalone event | none | Purged |
| Any event, they're a guest | — | They leave |

- Automatic (Dan, 2026-12-21). The new owner isn't asked first: deletion can't wait on someone else. An owner who wants someone else hands the place over first (A13), and screen 2 links to that: "Choose someone else →". The screen names them by first name (masked, `.op-name`).
- Places this person created and **soft-deleted earlier** are purged too. Their data is still there today.

**A5. What happens to their data in a place that carries on.**

| Data | What happens |
|---|---|
| `users` row | **Kept as an empty marker**: `email` and `clerk_id` replaced by values built from the row's own random id, `full_name`, `avatar_url`, `referral_code`, `referred_by` null, consent false, `deleted_at` set |
| Location: `shopping_sessions.gps_*` (theirs), `list_items.checked_lat/lng` (checked by them) | Erased (null) |
| Location learned from them: `known_stores` rows they added | Coordinates erased; the store's name and visits stay |
| `stores` | Kept: public places with no person or household on them |
| Ratings and notes (`meal_cook_ratings`) | Deleted |
| `user_hidden_items`, `household_members`, `velayo_crew_members` | Deleted |
| Invites they made, still open | Closed |
| Gifts they gave (`meal_gifts`) | `given_by` null and `giver_first_name` taken out of `snapshot`. The link still works; the recipe is the household's |
| `beta_signups` with their email | Deleted |
| List rows, trips, cooks, events log, categories, asks | Stay. They point at the empty marker, so no name shows |
| Recipes (`meals.created_by`) and photos (`meal_photos.uploaded_by`, `household_item_photos.created_by`) | **Their choice** (A7) |
| Names typed as words: "Recipe by", "with", an Ask's label, `picked_by_labels`, a place's name | Stay. The household wrote them, and we can't tell whose name they are |

**The empty marker** is why other people's history doesn't break. Nothing in it says who it was.

**Their name stops showing everywhere** (Dan, 2026-12-21). One rule, whoever closed the account and why:
- Every surface that shows a person: Added by, checked by, picked by, who's cooking, cooked by, ratings, photo credit, gifts, the owner line, Home's activity, event guests. Each falls back to no name, or "someone" where the sentence needs one. The build lists each surface and tests it.
- **Other people's phones too:** members and names cached on the device are replaced at the next sync, not kept until a reload.
- The one exception is A5's last row: words a household typed itself ("Recipe by Dan"). They're the household's text, and matching them by name would also erase another Dan. A member can edit them.

**A6. Purge = really gone.** For each place being purged: its rows in every table, and its objects in `meal-photos`, `item-photos`, `household-photos` and `gift-photos`. Rows go in dependency order in one transaction per place. Objects go through the Storage API, listed by the household's folder. **Guard: refuse any place with another live member, checked inside the same transaction, after locking the place.**

**A7. Recipes and photos in a shared place: a switch, off by default.** "Also delete my recipes and photos."
- **Off** (default): they stay without a name. This is what the live policy says.
- **On:** recipes they created and photos they added are removed from every place, including copies of their photos received as gifts elsewhere. A planned meal comes off the board; its items stay on the list; other people's cook history for it goes with the recipe.
- **Why have it:** Apple's guidance says content people made, shared photos included, must be deleted with the account. Our policy keeps shared content for the household. The switch lets anyone delete everything, while the family's recipe box is safe by default.
- Hidden when every place is being purged, since everything goes anyway.
- The policy gains one sentence saying the choice exists (velayo-web, its own small prompt, before launch).

**A8. The order that survives a failure.** Edge Function `delete-account` (the client never does this itself):
1. Verify the Clerk token in the function (`verifyCaller`, as `meal-suggestion`). Require a check of who they are within the last 10 minutes, read **on the server** from the token's `fva` claim. Refuse otherwise.
2. Call one service-role database function that does A4 and A5 **in a single transaction** and writes an `account_deletions` row: who (user id, `clerk_id`), the switch, places to purge, and a timestamp per step. All or nothing.
3. Delete the Clerk user (Backend API). "Not found" counts as done.
4. Purge (A6), and A7's photos when on.
5. Stamp `completed_at`, and 24 hours later clear `clerk_id` from the row. What stays is a random id and dates.

- **Every step can be run again safely.** A daily job (beside the photo sweep) finishes any row with no `completed_at`, and reports counts only.
- **Database first, then Clerk.** The other way round, a failure would lock the person out with their data still here.
- **No coming back by accident:** `bootstrap_new_user` refuses a `clerk_id` that has an `account_deletions` row, so an open tab can't re-create the account. Signing up later with the same email gives a new Clerk id and a clean start.
- Two requests at once: the second finds the row and returns the same answer.
- Logs carry counts and step names only. Never an email, a name, an id or a path.

**A8, the design review's fixes (2026-12-23, prompt 76dedf5; built in 104, proofs 73/73 on dev).**
1. **Lock before planning.** Step 2 locks every place the person is in or created (and the events those host), in id order, before it works out the plan. Two members deleting at once: the second waits, then plans with the first gone. A join waits too.
2. **Nobody is left in a place without an owner.** Step 2 closes every open invite to a place that will be purged, whoever made it. If a purge still finds a live member, the place goes to the one who joined earliest and comes off the purge list. If an event's host gained a member, the host is handed over and the event follows it.
3. **Never delete a place the screen didn't show.** Step 2 takes the ids screen 2 listed as deleted. If the plan would purge any other, it refuses with `OPD01` and changes nothing; the app shows screen 2 again. Purging fewer is fine.
4. **One stuck place doesn't hold up the rest.** A place D4 refuses (or a host whose events are all stuck) is recorded as stuck. The other places, the photos and the Clerk step finish; `clerk_id` is cleared 24 hours after those (the "no coming back" guard holds until then). The daily job reports the stuck place and tries it again until it's resolved.
5. **With the switch on, the header photo goes too** when they uploaded it (read from `storage.objects.owner_id` before D5 clears it): the object is removed and the place's photo resets.
6. **An empty crew goes** when its last member leaves this way.

**A9. Before it can run on prod.**
- **A verified, off-site `pg_dump` of prod right before the prod migration**, its contents checked by listing. This is the first code that permanently deletes households, and there's no undo.
- **The paid Supabase plan with daily backups comes after this ships** (Dan, 2026-12-21). Until then, take the same dump weekly, so a mistake costs days, not everything. A dump holds deleted people's details, so **delete each one after 30 days**. That also keeps the policy's "Backups age out on a regular schedule" true.
- New function secret: Clerk's secret key, dev and prod each their own. Set by Dan, never in chat or git.
- Clerk Dashboard: "Allow users to delete their accounts" stays **off**, so Clerk can't delete someone while our database keeps them.

**A10. On the phone.**
- Needs signal. Off grid, the row says "Needs signal for now" at the tap.
- After success: clear every `op_*` key and queue on the device, including unsent check-offs, then sign out. Mark it a deliberate loss first, so no "session lost" notice shows.
- Their other devices: the next request fails to sign in and lands on the signed-out welcome.
- If step 2 fails: "That didn't work. Nothing was deleted." If a later step fails, the person still sees screen 4, because their details are already gone and the daily job finishes.

**A11. Requests by email** (privacy@): the same function, run by Dan for a named user after checking they own the address. One path, never hand-written SQL.

**A12. When a member has died** (Dan: "a normal part of life… let the next person take over"). They can't enter the emailed code, so the in-app flow can't serve this. Their family writes to support@, and a person handles it.
- **Never a button in the app.** "This person died, let me take over" would let anyone with a grudge take a place or erase someone.
- **Who can ask:** a live member of a place that person belonged to. We ask for something that shows the death (an obituary or a certificate), look at it, and don't keep a copy.
- **A safety wait:** we write to the account's own email and wait 14 days. If it has no email, a person texts and calls its number instead. Any reply or sign-in stops it.
- **Two separate acts:** (1) hand over ownership, to the person the family names (A4's rule is only the fallback); (2) close the account, which is the ordinary deletion, name included.
- **The family can stop after (1).** While the account stays open, the name stays on that person's recipes and photos. We tell them this plainly before (2), because closing can't be undone.
- A person writes the reply; no automatic "account deleted" message.

**A13. Hand over a place while you're well** (Dan, 2026-12-21: in this build).
- **Where:** the Edit place sheet, owner only, above Delete: **Hand over {place} →**. Shown when there's another live member.
- **The sheet** (screen 5): pick a member, then "Helen will be able to edit and delete Madbury. You'll stay as a member." → **Make Helen the owner**.
- **Immediate, no approval.** Nothing is lost, and Helen can hand it back. Afterwards the old owner can leave like anyone else.
- `transfer_household_owner(p_household_id, p_new_owner)`: caller from the token and must be the live owner; target must be a live direct member with an open account; locks the place; swaps both roles and sets `households.created_by` in one transaction. Exactly one owner before and after. Standalone events work the same way; a household event follows its host, so it has no handover of its own.
- A4 and A12 use the same inner function, so there's one way ownership ever moves.
- **The "Created by" line becomes the owner line,** because `created_by` now means owner: "Helen is the owner. Only Helen can delete it." / "You're the owner." The creation date stays.
- `get_place_loss` (099) names `created_by` as the deleter. Still right: only the owner can delete.

**A14. Help and legal links in the app** (Dan asked, 2026-12-21). Apple requires the privacy policy link inside the app as well as in the store listing, and an easy way to contact us from the app. The app has neither today.
- **Profile sheet**, a **Help** group between Preferences and Sign out: **Help & support →** (velayo.ai/support), **Privacy policy →** (velayo.ai/privacy), **Terms of service →** (velayo.ai/terms). The pages stay on the website, so there's one copy to keep right.
- **Signed out too:** one quiet line under the sign-in pair, "Privacy · Terms · Support". People should be able to read the policy before they sign up.
- Web: a new tab (`rel="noopener"`). Native: the in-app browser, never leaving the app.
- Off grid: "Needs signal for now", as A10.
- **Can ship first.** No server work; it's its own commit and doesn't wait for deletion.

## Not covered, on purpose

- **Mailchimp:** the waitlist is separate; every email has an unsubscribe link. privacy@ requests cover both.
- **Splunk:** recordings are masked and tagged only with a random household id, and expire on their own.
- **Billing:** nothing to cancel today. When Apple purchases arrive, screen 2 must say billing continues until it's cancelled with Apple, and link there.
- **Sign in with Apple:** if we offer it, Apple requires revoking its token on deletion. Check when the native app picks its sign-in methods.
- **Harbour:** one Velayo account across apps changes what "delete" covers. Revisit with the second app.

## Build order

1. Migration on dev: `account_deletions` (no client grants), the preview function, the transaction function, the purge function, the ownership function (A13), the `bootstrap_new_user` guard. Build the list of tables from the **live** schema: every foreign key to `users` and `households`, every coordinate, email and name column. Fail the proofs if a new one isn't in A5, so tables added later can't be forgotten.
2. Edge Function and daily job on dev, with a dry run that reports counts.
3. The client: the Help links (A14, any time), then hand over (small, reversible, useful alone), then delete.
4. Dev walk (below), then A9, then prod: migration → function → client, each on Dan's go.

## Verify

**Proofs, rolled back, on dev:** one fixture person who is owner with others, owner alone, member, standalone-event creator with and without guests, guest, giver of a gift, rater, photo uploader, and creator of a place soft-deleted earlier.
- After: a search of every text and json column in the database finds neither their email, full name nor Clerk id (the words in A5's last row excepted). No coordinates of theirs remain.
- Purged places: zero rows in every table and zero objects in all four buckets.
- **Every other household's row counts are unchanged.**
- A place with another live member cannot be purged, even when asked for directly.
- Not callable by anon, by a signed-in user for someone else, or without the recent check.
- Killed after each step, a re-run finishes. A second request does no more.
- The old token can't bootstrap. The same email can sign up fresh, and so can the same phone number. An account with no email deletes cleanly, with its code sent by text.
- Handover: refused for a non-owner, a non-member target, a closed account, and yourself. Two at once leave exactly one owner. A deletion right after uses the new owner.
- Names: with a second member signed in, no surface in the A5 list shows the deleted person's name, after a sync and after a reload.

**Dan's walk (dev, two test accounts):**
1. Profile shows Delete account, under Sign out.
2. The screen lists each real place with the right outcome and the right new owner.
3. "Keep my account" and × change nothing.
4. Delete with the switch off: the other phone keeps the list, meals and photos, no name on them, and the new owner can edit and delete the place.
5. Delete with the switch on: that person's recipes and photos are gone from the other phone.
6. Sign up again with the same email: a brand-new, empty start.
7. Hand over a place: the other phone gets Delete and the owner line; yours loses Delete and gains Leave.
8. Profile › Help: all three links open the right page. Signed out, the same three are there.

## Settled (Dan, 2026-12-21)

- The switch for recipes and photos: yes, off by default (A7).
- The earliest-joined member takes over automatically (A4), and owners can hand over in the app (A13).
- A deleted person's name shows nowhere, in every case (A5). This replaced the design chat's idea of keeping a deceased member's name.
- Immediate after the code, by phone or email, no undo (A2, A3).
- The paid backup plan comes after this ships; a checked dump before and weekly until then (A9).

*Not legal advice: if a lawyer reads the policy before launch, have them read A5, A7 and A12 too. Rules about a deceased person's accounts differ by state.*
