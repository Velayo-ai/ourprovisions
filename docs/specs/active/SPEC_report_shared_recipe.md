# SPEC — Report this: shared recipes

*Design chat, Dan 2026-12-24. Status: approved, not built. Needed before the App Store. Read against dev `0fde44b`, prod main `b1f1844`. Migration number: the next free one at build (104 is taken by `acctdel/104-draft`).*

*Mockup: "Report this: shared recipes", 9 screens, in Dan's artifacts. The words of record are in this file, so the build doesn't depend on opening it.*

*Changed the same night: shared photos are **food only** (R1, R2). It replaces the first version's "faces yes, bodies no".*

## Why

- The live Terms (velayo.ai/terms, section 07) say a real person looks at every report and we remove what breaks the rules. Today the only way to report is email.
- A gift link opens for anyone, signed in or not, and can carry a showcase photo.
- App Review Guideline 1.2 asks for four things: a way to report with timely answers, published contact details, blocking abusive people, and filtering before posting. **This spec covers the first and part of the third.** The Help links cover the second. The rest is the follow-on spec (end of this file).
- Apple's text gives no number of hours. Developers have posted rejections that demanded 24. **Our own target is 24 hours; the app never promises a time.**

## What the code does today, and why it isn't enough

1. `revoke_meal_gifts` isn't a takedown. Any member can call `give_meal` again a minute later.
2. Revoking doesn't recall a signed photo URL. One already issued works for up to an hour.
3. Copies saved by other households keep the photo (`meal_photos.received_at`).
4. **`meal_gifts` is readable by the giving household.** Any report or pause mark there would tell them.
5. **Members can write to `households` and `meals` directly.** A "blocked" column there could be cleared by the household it blocks. Blocks live in their own table.
6. Nothing sends email. Supabase functions can't use ports 25 or 587, so it needs an HTTP email API.
7. The photo sweep erases soft-deleted photos after 30 days, so soft-deleting alone doesn't keep evidence.

## Decisions (Dan, 2026-12-24)

| # | Decision |
|---|---|
| R1 | **Shared recipe photos show the food. No people.** Fine: food, drinks, ingredients, the table, a handwritten recipe card, a hand holding the plate. Not fine: anyone's face or body, even in the background. Start strict; loosening later is easy, tightening means pulling down photos people already shared. |
| R2 | **At home, faces are welcome**, children's included: those photos never leave the household. Nudity isn't allowed anywhere (Terms 07). |
| R3 | A report that a photo is sexual or shows a person **hides it at once**, until Dan decides. Once he clears that photo, later reports can't hide it again. |
| R4 | Report emails go through **Resend** and **never contain the photo**. |
| R5 | The sharer hears only if we act, and never who reported it. |
| R6 | The household header photo is out of scope: only signed-in members can load it, and it never travels with a gift. |
| R7 | The check at sharing time and "don't show me anything else from this household" are the next spec. Both ship before App Store submission. |

## 1. Where the link sits

"Report this": 13 px, `#6f5a45`, underlined, 44 px tap area.

| Place | Where exactly |
|---|---|
| `GiftCard`, signed out | On the card, right end of the ingredient-count row |
| `MealSheet` with a gift, signed in | In the "{First} gave you this" banner, right end, level with "Adding to {place}" when that shows |
| `GiftArrivalSheet`, kind `already` only | A quiet line under the buttons, so reopening the link after saving still offers it |

Not shown to the giving place on its own gift (kinds `giving`, `giving_deleted`), or on a dead link.

## 2. What the person sees

One bottom sheet (`PhotoSheet`). It opens over the card or form without losing anything typed there.

**Title:** What's wrong with it?

| Key | Label | Hides the photo |
|---|---|---|
| `sexual` | It's sexual | Yes |
| `person` | It shows a person | Yes |
| `cruel` | It's hateful, threatening or cruel | No |
| `mine` | It uses my photo, recipe or details | No |
| `other` | Something else | No |

- Nothing is chosen at first. **Send report** is off until one is.
- **Anything else we should know?** Optional, 500 characters.
- **Your email, if you'd like a reply.** Optional. Shown when signed out, and to a signed-in person whose account has no email. Otherwise the account's email is used and the field isn't shown.
- Under the button: "We never tell them who reported it."

**Sent:** "Thank you for telling us." / "A real person will look at it." Add "We've hidden the photo until they do." **only when the server says it did.** Button: Done. Afterwards the card shows with no photo, and "Report this" becomes "Reported".

**When it fails:** "Couldn't send that. Try again, or write to support@velayo.ai." Everything typed stays. Offline: "Needs signal for now." Never queue a report silently.

## 3. What gets stored

Three tables. **No grants to `anon` or `authenticated`, RLS on, no policies.** Only the function (service role) touches them.

- **`recipe_reports`**: gift, source household, source meal and photo (all SET NULL), reason, note, reply email, reporter's user id (SET NULL), a copy of the recipe and the giver's note as they were when reported, `created_at`, `emailed_at`, `closed_at`, outcome, `hold_photo`, `evidence`.
- **`sharing_blocks`**: exactly one of household, meal or photo; the reason; Dan's own line for `other`; `quiet` (no notice); `created_at`; `lifted_at`.
- **`report_reviewers`**: user ids allowed to review. One row, Dan, added by hand on each database. No screen adds one.

**One new column, `meal_gifts.source_photo_id`** (→ `meal_photos`, SET NULL), written by `give_meal`. Today a gift doesn't record which photo it carried. For older gifts it's null: treat every live gift of the same meal as carrying the photo.

**Bucket `report-hold`:** private, no policies at all. Service role only.

## 4. The function: `recipe-reports`

One Edge Function. `verifyCaller` (as `meal-suggestion`) for every action except `report`, which a signed-out person may call.

**`report`** (gift code, reason, note, email)
1. Find a live gift by code. Unknown and revoked give the same answer. The code is what stops strangers reporting at random.
2. Save the report **first**.
3. For `sexual` and `person`, if the photo hasn't been cleared before: hide it (below).
4. Send the email. A failure never fails the report; `emailed_at` stays null and the backstop retries.
5. Return only `{ ok, photo_hidden }`.

Limits: 5 reports per gift per hour and 20 open per gift. Past that, answer "We already have this one. Thank you." and store nothing. One email per gift per hour. A signed-in person's second report on a gift replaces their first. Store no IP address.

**Hiding a photo**
- Move the gift's `view` and `thumb` objects from `gift-photos` to `report-hold`, for every live gift carrying that photo. Moving, not just marking, is what stops a signed URL that's already out.
- `preview_meal_gift_public`, `preview_meal_gift` and `gift_photo_readable` treat a hidden photo as no photo. The card falls back to its sand plate.
- **A new gift made while the photo is hidden is born hidden.** The Give sheet looks normal, so nothing gives the report away (R5).
- Clearing it moves the objects back.

**`get` / `decide`** (reviewer only): the caller must be in `report_reviewers`, checked on the server on every call. Everyone else gets the same answer as an unknown id. The photo is signed for 60 seconds, only when Dan taps to see it.

**Outcomes**

| Dan taps | What happens |
|---|---|
| **Stop sharing the photo** | The photo is blocked. Removed from every live gift **and from copies other households saved**. The household keeps it at home. Links keep working. `give_meal` skips it and `set_photo_kind` refuses to make it a showcase. |
| **Take the recipe down** | The meal is blocked, all its gifts are revoked, their photos and saved copies of the photo are removed. `give_meal` refuses it. Copies of the *recipe* stay with the households that saved them. |
| **Nothing wrong here** | Closed. The photo comes back and can't be auto-hidden again. |
| **It's more serious than that** | Takes the recipe down, plus any of: **remove the photo everywhere** (their household too; on by default) · **stop this household sharing** (all links stop, no new ones) · **keep it as evidence** (stays in `report-hold`, `quiet`, no notice) |

- `decide` is safe to run twice. If a storage move fails partway, the report stays open and says what's left.
- Removed objects go to `report-hold` first, never straight to deletion.
- If the source meal was already deleted, act on the reported gift and the photo.
- **Closing an account** isn't a button in v1. Dan does it by hand in Clerk; put the steps in the function's README.
- Lifting a block is a documented SQL step in v1.

## 5. What Dan gets

**Email** to support@velayo.ai. Subject: `Report: {reason}, {recipe}`. Body: whether the photo is hidden, what they said, who reported it (and the reply address), who shared it and when, how many earlier reports that household has, and one button, **Open the report**. No photo, no action links: mail scanners open links by themselves.

**Review page**, `/review/{report id}`, built for a phone:
- The path is held and cleaned by `preRum` the way `/g/` is, so it survives sign-in and never reaches Splunk.
- Not a reviewer: ordinary Home, no hint that a page exists.
- The photo stays covered until tapped. The whole page is `op-replay-block`.
- Order: when and why, their words, the photo, the recipe (full text and the giver's note behind "Read the recipe and note"), then the four choices.
- For `other`, acting asks for one line the sharer will see.
- After a decision: "Done." and what changed.

**Backstop:** a GitHub Actions job every 6 hours, on the photo sweep's pattern (shared secret, counts only in the log). It resends any email that failed, sends one reminder for a report open 12 hours, and **fails the run** if a report has been open 20 hours, so GitHub emails Dan too.

## 6. What the sharer sees

Only after Dan acts, and only if the block isn't `quiet`. Every member of the household sees it; recipes belong to the household.

- **Home (calm):** one line in the family-news place: "We took the photo off your shared {recipe}." or "We took down your shared {recipe}.", with **Why?** It comes before family news and stays until someone on that phone opens it.
- **The Give sheet** on that recipe, always, calm Home or not: the same words where Give would be, if the recipe or household is blocked. If only the photo is blocked, Give works and the photo row reads "No photo goes with it".
- Served by one member-checked RPC, `my_sharing_notices(household)`: recipe name, what we did, the reason key and Dan's line. Never that there was a report, how many, or from whom.

**The Why? sheet**

| Reason | Title | First line |
|---|---|---|
| `person` | Shared photos are just the food. | We don't allow people in photos shared beyond your household. |
| `sexual` | We keep recipes family-friendly. | We don't allow sexual content or nudity. |
| `cruel` | Shared recipes are kind here. | We don't allow hateful, threatening or cruel content. |
| `mine` | This one belongs to someone else. | We don't allow sharing someone's photo, recipe or details without their permission. |
| `other` | This one broke our house rules. | *(Dan's line)* |

Then what we did:
- Photo only: "We took the photo off the {recipe} you shared. Your family still has it, and the recipe's link still works."
- Recipe: "We took down the {recipe} you shared. Your family still has the recipe, and its link no longer works."
- Photo removed everywhere: "We removed the photo." and never "your family still has it".
- Household stopped: "Your household can't share recipes for now."

Then: "Think we got it wrong? **Write to us**" (mailto support@velayo.ai). Buttons: House rules (velayo.ai/terms) · OK.

**Someone else with the link:** a recipe taken down reads like any stopped link today. Nothing new.

## 7. The worst case

If Dan learns of an apparent sexual image of a child, US law (18 U.S.C. 2258A) requires a report to NCMEC's CyberTipline as soon as reasonably possible, and what was reported must be preserved for a year. It doesn't require us to go looking.

- Choose **more serious**, with **keep it as evidence** on. Don't download, forward or screenshot the photo.
- Evidence is never swept, and never erased by account or household deletion while the year runs.
- Before the public launch, Dan asks NCMEC about registering as a provider (espteam@ncmec.org).
- The README carries these steps and the CyberTipline address.
- **Legal cost (Dan, 2026-12-24: can't spend much now).** A lawyer's read doesn't block this while members are friends and family. One review of the Terms, Privacy and sections 7 and 8 together is recommended before the public App Store launch. This isn't legal advice.

## 8. How long we keep it *(the design chat's proposal; Dan can change it)*

| What | Kept |
|---|---|
| The reporter's note and email | 90 days after the report closes |
| Removed photos in `report-hold` | 30 days, so a mistake can be undone |
| Evidence | At least 1 year, then by hand |
| The report's reason, dates and outcome | Kept |

The backstop job does the clearing.

**Account deletion (`SPEC_account_deletion` A5) gains rows:** reports they made lose their user id, email and note. Reports about a purged place are deleted, evidence excepted. `sharing_blocks` go with the household. Without these, 104's table inventory should fail its proofs, which is what it's for.

## 9. Words on velayo.ai (its own prompt; publish with the prod release)

- **Terms 07:** keep "Publicly share a photo that shows a child's face" and add under it "Share a recipe photo with people in it. Shared photos show the food." Change "write to support@velayo.ai" to "tap Report this on a shared recipe, or write to support@velayo.ai". Dan decides whether this counts as a change that needs the Terms' 14 days' notice.
- **Privacy:** Resend as a service we use; what a report stores and for how long.

## Build order (one tested change at a time)

**Step 0, report before building:**
1. Does moving a storage object make an already issued signed URL fail at once, or does Supabase's CDN keep serving it? Measure on dev. If it's cached, report how long.
2. Which direct client writes exist today on `meals`, `meal_photos` and `households`? This checks finding 5, and that no client path can set `showcase` around `set_photo_kind`.
3. Resend's current free allowance and what it stores.
4. How many live gifts carry a photo, on dev and prod (counts only). Dan looks at any with people in them and tells those households himself, before this goes live.

**Then:**
1. Migration on dev: tables, bucket, `source_photo_id`, the changed functions, `my_sharing_notices`. Proofs rolled back.
2. The function and the backstop job.
3. The report link and sheet, and the review page.
4. The sharer's notice.
5. Dan's walk on dev, then prod: migration → function → client, each on Dan's go.

**Dan's part:** a Resend account under dan@velayo.ai; its DNS records in Cloudflare on a **subdomain** (such as `notify.velayo.ai`), so a problem there can't hurt velayo.ai's own mail; the API key as a function secret on dev, then prod.

`src/lib/supabaseAnon.js` is fenced to exactly two calls by a test. This adds a third, `functions.invoke("recipe-reports")`. Change the test on purpose, in the same commit, and keep the fence.

Fixed copy joins the replay allow-list. The person's note, their email and the recipe never do.

## Verify

**Proofs on dev**
- `anon` and `authenticated` can't read or write any of the three tables or `report-hold`.
- **A giving-household member finds no trace of an open report** in any table, RPC or bucket they can reach, including on a gift made while the photo is hidden.
- A member can't lift a block, through the API or the app.
- A report with a bad, revoked or unknown code stores nothing and answers the same way each time.
- `sexual` and `person` hide the photo; the other three don't; a cleared photo doesn't hide again.
- A signed URL issued before the hide stops working (or within Step 0's measured time).
- After "Stop sharing": gone from every gift and every saved copy, still in the giver's home, refused as a showcase, skipped by `give_meal`.
- After "Take the recipe down": every link dead, `give_meal` refuses, saved recipes untouched.
- "Stop this household sharing" stops every meal and no other household.
- Evidence survives the sweep, household deletion and account deletion.
- With Resend's key wrong: the report is saved and the person sees success; the backstop sends it once the key is right.
- `get` and `decide` as a non-reviewer look the same as an unknown id.

**Dan's walk (dev, two phones)**
1. Share a recipe with a photo. Open the link signed out: Report this is on the card.
2. Report "It shows a person". The photo goes from the card. The sharing phone shows nothing.
3. The email arrives with no photo in it. Open the report on the phone.
4. Tap to see the photo, then **Nothing wrong here**. The photo comes back. Report it again: it stays.
5. On a second recipe, saved first by another household: **Stop sharing the photo**. It leaves the link and the saved copy, and stays in the sharer's home. Their Home says why.
6. Give that recipe again: no photo goes with it.
7. On a third: **Take the recipe down**. The link stops, and the Give sheet says why.
8. Open `/review/…` signed in as someone else: ordinary Home.

## Not in this spec

- **Next spec, before submission:** check a recipe and its photo when someone taps Give (Apple's filter), against R1 ("is there a person in it?") and the house rules; and "Don't show me anything else from this household". Photos kept at home aren't sent to an AI.
- **Events, open question:** an event is stored as a household whose members include guests from other homes, so an event's header photo may reach beyond the household. Should people be allowed in it?
- **Crew sharing:** on 2026-12-20 Dan decided a family could open children's photos to its crew if both sides agree. That is the natural place to bring people back into shared photos.
- **Copyright claims:** `mine` catches the everyday case. Before the public launch, Dan registers a DMCA agent for Velayo with the US Copyright Office himself ($6, renewed every three years), and the Terms name that contact.
