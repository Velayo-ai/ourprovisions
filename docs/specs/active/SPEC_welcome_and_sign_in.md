# SPEC: Welcome and sign-in, from a tapped link to a first list

**Status:** design approved by Dan, 2026-12-23. Not built. Every product question is settled. The one item marked **[proposed]** is a build detail for Step 0.
**Scope:** OurProvisions, web first. The native app uses the same screens and the same accounts. Part of getting ready for the App Store.
**Code read at:** dev `bab382d`, main `e5a98c8`.
**Mockup:** https://claude.ai/artifact/MV9mSwuiZzCuPtWmEBHyQj (private to Dan). The mockup sets layout and tone; where it and this spec differ, this spec wins.
**Touches:** Clerk settings, the signed-out screen, two migrations, the profile sheet, the link preview image. Sign-in and prod data, so careful mode throughout.

## 1. Why

Dan shared the app with Craig and watched him join: a generic page, a form with a password, five or six screens, then an emailed code that didn't turn up where he looked. He was polite about it. Most people would leave.

What the code and the live settings show:
- **The first screen ignores the link.** "Your household's living grocery list" with Sign In / Sign Up, whoever sent it and whatever for.
- **Prod asks for an email and a password.** The emailed code already proves the address, so the password adds only work.
- **Clerk's application name is "Velayo", with no logo.** The code email most likely carried a name Craig had never heard. (An open ROADMAP row since 2026-09-24.)
- **Then one more screen,** asking him to name his place.

**Goal:** tap the link, prove who you are with a tap or two, add your name, and you're on a list.

## 2. Decisions (Dan, 2026-12-23)

| # | Decision |
|---|---|
| W1 | **It's a Velayo account, introduced through the app they came for.** The app leads. One quiet line under the buttons: "This creates your Velayo account. It works across all our apps." **The Velayo mark sits beside that line, at the bottom; the OurProvisions wordmark is at the top** (Dan, 2026-12-23). Velayo leads only when someone who already has an account opens a second app. OurPoker shares this login, which replaces the June 2026 "likely standalone" note. |
| W2 | **The first screen says who sent you and what for.** Different top, same bottom (section 3). |
| W3 | **One way in.** Continue with Google · Text me a code · "Use email instead". No separate Sign In and Sign Up, and no password. The same buttons serve new and returning people. |
| W4 | **His phone does the typing.** The number and code boxes are marked so the phone can offer both (section 4). |
| W5 | **First name only, right after the code,** and only when we don't already have one. No profile form, no wizard, no favourite meal. |
| W6 | **A new person lands on the List.** The grocery list comes first; meal planning comes later (section 6). |
| W7 | **Naming the place waits** until they first invite someone. The "Welcome aboard" sheet stops opening by itself. |
| W8 | **Email comes later, as a backup way in.** Asked after the second finished trip, so it never lands beside the invite, and always available in the profile sheet. The app works fully without one. |
| W9 | **Accounts are never merged on a guess.** Not on a name, not on a shared email. Only when the person proves both are theirs and asks. |
| W10 | **The preview card matches the app:** espresso and cream, "One grocery list for everyone at home." |
| W11 | **The app icon is never a picture on a screen** (Dan, 2026-12-23). It belongs on the home screen and the browser tab. Inside a page, a card or an email, use the wordmark. |

## 3. The welcome screen

Replaces `HomeWelcome`. It's our own screen, not Clerk's pop-up.

**The top, first match wins** (from the codes `preRum` already holds):

| # | Held | Headline | Under it |
|---|---|---|---|
| 1 | Invite to an event | "{Dan} invited you to {Poker Weekend}" | The dates, then "One shared list for everything you need." |
| 2 | Invite to a household | "{Dan} invited you to join {Madbury}" | "You'll share one grocery list with everyone there." Then: See what's needed · Add what you'd like · Check things off in the store |
| 3 | A gifted recipe (`/g/`) | The existing gift card, unchanged | Its button opens the same way in |
| 4 | Share the app (`?ref=`) | "{Dan} thinks you'll like OurProvisions" | "One grocery list for everyone at home. Anyone adds, anyone shops." and a small sample list |
| 5 | Nothing | "One grocery list for everyone at home" | The same sample list |

- **Share the app never says "invited".** That word means joining something (DECISIONS 2026-07-16).
- **No OurPoker line** on the event screen until OurPoker exists.
- **The sample list uses the demo names** (Sam, Alex, Mia), never real household data.
- **If the names can't be read** (unknown, used or expired code, no signal, or no answer in 2 seconds): rows 1 and 2 show "You've been invited to a shared list", row 4 shows row 5's headline. Once a headline has shown, don't swap it.
- **Under the Velayo line (Dan, 2026-12-23):** "By continuing you agree to our Terms and Privacy Policy", both linked. It isn't in the mockup, and it depends on the Terms refresh already owed.

### Reading the names before sign-in

A new read-only function, on the pattern of `preview_meal_gift_public` (072 section 6):
- It returns only: the inviter's **first name**, the place or event name, its kind, and an event's dates. Never members, a count, a full name, an email or an id.
- Unknown, used and expired codes all return the same empty answer.
- Referral codes get first name only.

**Short codes for the app, long codes to get into a place (Dan, 2026-12-23).** A Share the app code opens nothing, so it stays short, as it is today (8 characters). An invite to a household or an event lets someone in, so it gets longer. Today `createInvite` makes 6 characters with `Math.random()`. Letting signed-out visitors look codes up makes guessing easier, and a guessed code is a way into a household. So: new household and event invites get **10 characters** from the gift-code alphabet, made by the database, and the preview answers only for codes of that length. Old links still join as they do now, with the general headline. Ten characters can still be typed from the share text.

## 4. Getting in

### Google
As today, but from our button. The app has no router: `App.js` rewrites any path back to `/`, so the return trip from Google needs handling before that runs (Step 0).

### Text me a code (Slice 2)
1. **Number.** `type="tel"`, `autocomplete="tel"`. The number pad opens at once. +1 assumed; formats as typed; a pasted number works with or without dashes or +1. "We'll text you a code to sign in. Message rates may apply."
2. **Code.** `autocomplete="one-time-code"`, `inputmode="numeric"`. Six digits sign in by themselves. Send a new code (after 30 seconds) · Change number · Use email instead.

The number isn't stored by us, in the URL, or in browser storage. **We can't learn it from the share:** the phone's share sheet never tells the app who was picked.

### Email
The same two steps with an address. The code screen says where to look: "Sent to {address} from OurProvisions by Velayo. Check spam if it isn't there in a minute."

### New or returning
Try sign-in first; if the number or address is unknown, carry on as a new account without asking. The person never has to know which they are.

### When it goes wrong

| What happened | What they see |
|---|---|
| Wrong code | "That code didn't work." Box cleared, same screen |
| Expired code | "That code has expired." with Send a new code |
| Too many tries | "Too many tries. Wait a few minutes, or use email instead." |
| Number we can't text | "We can't text that number yet. Use email instead." |
| No signal | "Signing in needs signal." The number they typed stays |

### The name screen
"What should we call you?" One field, `autocomplete="given-name"`, required. "It shows next to what you add, like 'Added by Craig'." Button: **Start my list**, or **Join {Madbury}** / **Join {Poker Weekend}** from an invite.

At the bottom: "Already use OurProvisions? **Sign in the way you did before**".

**How it works [proposed]: make First name required in Clerk.** Clerk then holds the sign-up open until the name arrives, so no account and no household exist yet. Someone who taps "the way you did before" leaves nothing behind to clean up. Step 0 proves this on dev. If it doesn't behave that way, hold `bootstrap_new_user` until the name is in.

## 5. Where they land

| Who | Lands on |
|---|---|
| New, from Share the app or no link | **The List**, empty |
| New, from a household invite | That household's List |
| New, from an event invite | The event |
| New, from a gifted recipe | The gifted recipe, as today |
| Returning, no link | As any open of the app today |
| Returning, from an invite | The place they were invited to |

- **Works with Home as the front door.** `SPEC_home_calm` Amendment 3 opens every new visit on Home. Add one row above its row 2: a person's **first arrival after signing up** lands on the List. Every later open follows Amendment 3.
- **The empty list, for a new solo person:** "What do you need?", the add box, and three quick taps: Milk, Eggs, Coffee. A place with two or more people keeps today's "What do we need?".
- **"Plan a meal" leaves the empty-list guide until the household has finished one trip.** Add items and Browse stay. (Changes `SPEC_one_list` R10.) Plan stays in the menu for anyone who looks.
- **The place is still called "My Household" underneath.** The first tap on Invite aboard asks "What should we call your place?" before the link is made, so no invite ever says "join My Household". Skipping it is not offered there.

### Home for someone on their own (Dan, 2026-12-23, from his own dev sign-up)

Seen on dev `3b3771d`: a brand-new person alone in their place read "Let's build our list." and "Everyone in the house can add to it.", with "Invite your household →" beside Add items.

- **Wording when the place has one member:** "Let's build your list." with "Add what you need, then check it off in the store." With two or more members, today's words stay.
- **"Invite your household →" is off Home until the household has finished one shopping trip.** After that it shows as today. While the invite clip or its small card is on Home, the link stays off, because the card has the same button. Once the card is gone and they're still alone, the link shows.
- Inviting is never blocked: the household name at the top opens it from day one.
- This changes the new-household screen in `SPEC_home_calm`.

## 6. The path after that

One step at a time, each earned by the one before.

| Finished trips | What Home offers next | Skipped when |
|---|---|---|
| 0 | Nothing. He adds, he shops, and Home says "All set." | |
| 1 | **Invite your household:** the Family in the loop clip | A second member is already here |
| 2 | **Add an email:** the card in section 7 | The account has one |
| 3 | **Staples:** the clip | Not a phone, or no staples yet |
| 4 | **Ask:** the clip | The household has a live ask, or Ask is off |
| Later | **Meal planning.** Not in this spec; its own design | |

**One spot on Home for all of them (Dan, 2026-12-23).**
- **One at a time, and at most one new one per finished trip.** When one is skipped, the next in line moves up.
- **It stays until he swipes it away or a new one takes its place.** It also goes once he has done what it shows. A small × does the same as the swipe, for anyone who doesn't think to swipe or can't.
- **It plays by itself only the first time,** then rests as a **small card** with a play button. It never starts by itself again.
- **Gone from Home means gone for good,** by swipe or by replacement. Every clip stays in the Logbook. The email card is the one exception (section 7).
- **It sits under the shopping list, never above it and never full screen,** and the space closes when it's empty (Amendment 3 C).
- **It never appears during a trip,** over a sheet, or when a link opened the app somewhere else. It waits for the next open on Home.
- **A new one arrives on a new open,** or on coming back after 60 minutes or more, as Amendment 3 A counts it. Never at the moment of wrapping up.
- Remembered per phone, as the Logbook does.

**A clip has to earn its place (Dan, 2026-12-23).** We can drop any of them.
- The order lives in one list in the code, so removing or reordering a clip is a one-line change and breaks nothing.
- **Build the invite clip first.** Staples and Ask come only if people aren't finding those features without help.
- Measure each one: shown, played to the end, swiped away, and did the thing it shows. A clip most people swipe away, or whose feature people find anyway, goes.

**This fits "no text nudges" (12-03):** that ruling is about teaching the app in words. The email card protects the account and teaches nothing.

**Share it, after the first trip (Dan, 2026-12-23).** His words: now that you've built your list and shopped it, make it easier and invite your household.
- **On Home, the next time he opens the app.** Not when he adds something: opening the app is between tasks, adding is in the middle of one.
- **Above the clip:** "You built a list and shopped it. Make the next one easier: **invite your household.**" With an **Invite aboard** button, which asks for the place's name first (section 5). The button stays on the small resting card.
- **Not at the moment of wrapping up.** Home says "All set." then (`SPEC_home_calm` Amendment 3 D: give people permission to be done).
- With no sound. With Reduce Motion on, it shows the last frame and a play button.

**What this changes in `SPEC_logbook`:**
- 3.1: the tile's place is Home, not the List, for the founder's Family in the loop, Staples and Ask. The invitee's welcome clip (4.2) stays on the List, where they land.
- 3.1 and R4: a tile stays until it's swiped away, replaced, or done, instead of only resting until its rule retires it.
- 4.1, 4.3, 4.4: the table above decides when each one shows. Family in the loop needs one finished trip, not 3 items.
- The help buttons and the Logbook itself are unchanged.

**It needs calm Home.** If calm Home isn't on when this is built, this part waits for it.

## 7. Email later, and more than one way in

**The card:** "Add an email so you never lose your list." Add email · Not now. A swipe counts as Not now. It returns once, after the clips have had their turn, then never again. Remembered per phone, as the Logbook does.

**Why it matters:** if his number changes he's locked out, and phone companies give old numbers to new people.

**Profile sheet, new "Ways to sign in" section:** phone, email, Google (and Apple later). Add or change each one, always confirmed with a code. The last remaining way in can't be removed.

**Email is for sign-in, recovery and receipts.** A newsletter is a separate choice, off by default. Buying a plan will require an email, for receipts.

## 8. Two accounts, one person

| Case | What happens |
|---|---|
| Signs in a new way, sees the name screen, taps "the way you did before" | They sign in to their real account. We offer: "Add (603) 555-0142 to this account?" One code, done. Nothing to merge |
| Adds an email or number that belongs to another account | "You already have an account with this email." |
| … and **this** account is empty | Sign in to the other one, then add this number there. The empty account is closed |
| … and both have things in them | "Contact us." Handled by hand for now |

- **Empty** means: one place, only them in it, no items ever added, no trips, no meals. Checked on the server, never by the phone.
- **Closing the empty account uses `SPEC_account_deletion`'s function.** Until that ships, treat this case as "Contact us" too.
- **A merge by hand:** proof of both accounts, memberships move to the one kept, lists are never mixed, and the closed account can be restored for 30 days. Write the steps down the first time it happens.
- **Before texting goes live on prod,** ask current users to add their number in the profile sheet. That prevents most of these.

## 9. Database (next free migration numbers)

**Migration A (Slice 1):** the preview function, and invite codes made by the database.

**Migration B (Slice 2): an account can exist without an email.**
- `users.email` becomes nullable and stays unique. Several empty emails are fine.
- `bootstrap_new_user` starts from **094's version, the latest**:
  - `p_email` gets a default of null. Today the client passes `undefined` when there's no email; the key is dropped and the call can't find the function.
  - Keep the saved email when none is sent, instead of overwriting it with nothing.
  - **An email that already belongs to another row must not block sign-in.** Today that error would stop the app loading on every open. Save the rest, leave the email as it was, and record `email_conflict` (a yes/no, never the address).
- **Every place that falls back to an email for a name** (`email.split("@")[0]`, and the profile sheet) falls back to "Member" instead. Showing part of someone's email was never ideal anyway.

**Order on prod:** migration first, then the client, as with 036 / 037. **Rollback for B:** old clients keep working; making email required again fails once anyone has joined by phone, so the rollback script checks for that and stops.

**We don't copy phone numbers into our database.** Clerk holds them.

## 10. Clerk settings

| Setting | Now | Becomes | When |
|---|---|---|---|
| Application name | Velayo | **OurProvisions by Velayo** | Done 2026-12-23, dev and prod (one setting) |
| Logo | none | The one-line wordmark, "OurProvisions by VELAYO", not the app icon (W11) | Done 2026-12-23 |
| Favicon, support email | none | The app icon; support@velayo.ai | Done 2026-12-23 |
| Password at sign-up | Required | Off. "Add password to account" stays on. Clerk says this affects new users only; existing passwords keep working | **Dev: done 2026-12-23.** Sign-up walked by Dan; the code email came to his inbox within about a minute, from "OurProvisions by Velayo". Signing back in by code: **passed on dev** (Dan, 2026-12-23). **Prod: after 2026-12-25** |
| First name | Optional | Required | With Slice 1 |
| Phone | Off | On, code only; US and Canada | Slice 2 |
| Email | Required | Optional, as long as one way in exists | Slice 2 |
| Plan | Hobby (seen 2026-12-23) | **Pro**: production texting needs it ($25 a month, about 1 cent a text in the US and Canada, read 2026-12-22) | Slice 2 |
| Session length | Check | As long as Clerk sensibly allows. Clerk's pricing page says the free plan fixes it at 7 days, which would mean signing in every week | Slice 2 |

Dan makes these changes in the dashboard. Claude Code never holds a Clerk secret key.

**Sign-in address, its own spec before the App Store.** It's `clerk.ourprovisions.velayo.ai` today and should belong to the platform (June 2026 ruling). Clerk warns that changing it signs everyone out and brings a short outage. Do it while there are few users, and before Sign in with Apple is set up, so that isn't done twice.

## 11. App Store

- **Sign in with Apple (Slice 3).** Guideline 4.8: an app that offers Google must also offer a login that shares only name and email and lets people hide their email. Apple's meets that. It needs the developer account. Two traps: Apple sends the name only the first time, so save it then; and our sending address must be registered with Apple, or codes to hidden emails won't arrive.
- **Account deletion** is required too, and `SPEC_account_deletion` covers it. Amended 2026-12-23 for people who joined by phone: its safety check uses any way in they have, not only email.
- **Risk: signing in before trying anything.** Guideline 5.1.1(v) says apps without significant account features must work without a login. Ours are shared, synced lists, which is a fair case, but a reviewer may disagree. If so, the answer is the "Start a list" idea: use it first, sign up to keep it. It was raised as a later goal and Dan hasn't ruled on it. Decide in the native design session, before submission.
- **The reviewer needs to get in** without our texts or emails. Settle how in the native session.
- **Invite by text from your contacts** belongs in the native app: pick Craig, the text comes from you, and he sees "Text a code to the number ending in 42?" The code is still required, so a forwarded link lets nobody in. We'd delete a number that never joins.

## 12. Privacy

- **Session replay must never record these screens.** Today's rule excludes `#clerk-components`, which won't cover our own forms. Add an exclusion for the whole sign-in form in **both** environments, and prove it in a replay before prod.
- Names on the welcome screen carry `.op-name`, so they're masked.
- **The privacy policy must name phone numbers and texting before Slice 2 reaches prod** (velayo-web, its own small prompt).
- Texts are sign-in codes only. Never marketing.

## 13. Measuring it

Today we know an invite was tapped and joined, not where people stop between. Counts and fixed words only; never a name, number, address or code.

`welcome_shown {door}` → `sign_in_started {method}` → `code_sent {method}` → `code_result {ok, wrong, expired, limited}` → `name_shown` → `sign_in_done {method, new}` → first item added.

**The number to watch:** of people who tap a link, how many add a first item. Also time from tap to first item; suggested target for text sign-in: under a minute.

## 14. Slices

Each stands alone. All behind `REACT_APP_FEATURE_WELCOME`; with it off, today's screens are unchanged.

- **0. Clerk settings marked "Now",** plus the new preview image. The image is replaced under a new file name, because messaging apps keep the old one. No code beyond that.
- **1. Welcome, Google and email, name, landing.** Migration A. "Text me a code" is hidden, and email takes its place as the second button.
- **2. Text codes.** Migration B, ways to sign in, the email card, section 8. **Needs** Clerk Pro and the policy change.
- **3. Sign in with Apple.** With the native work, after the sign-in address moves.

## 15. Step 0: check before building, and report

1. Does a required first name hold the sign-up open in Clerk, with no account created, for Google as well as codes?
2. The return trip from Google with no router: `preRum`, the path rewrite in `App.js`, and `routerPush` / `routerReplace` in `index.js`. Does a held invite survive it on iPhone Safari and the Home Screen app?
3. Clerk's bot check needs its own place in a custom form. Where does it go, and what does a person see when it steps in?
4. Any `users` rows on prod sharing an email with a different or closed account? Count only.
5. Every reader of `users.email`, in SQL and in the client. The list above comes from a search, not a full read.
6. How does the harness sign in with no password box? Clerk's test addresses and test numbers take `424242` on dev.
7. The prod Clerk plan and session length (Dan reads these from the dashboard).
8. Anything here that contradicts the code.

## 16. Verify

**Jest:** each row of the tables in sections 3 and 5; the fallbacks; number formatting and pasting; each error; the empty-account test; what Home offers (0 to 5 trips; each skip rule; two members; swiped, replaced and done; same visit as the wrap-up, 59 and 61 minutes later; opened by a link; a clip taken out of the list); Home's wording and invite link (one member and two; 0 and 1 trips; clip showing and gone); flag off changes nothing.

**Migration proofs:** the preview returns only its listed fields; unknown, used, expired and short codes all look the same; two users with no email; sign-in with no email keeps a saved one; an email conflict still signs in; 094's event and invite behaviour is unchanged.

**On real phones, an iPhone and an Android** (none of this has been tried on a device yet):
- The phone offers the number, then the code.
- Share the app, a household invite and an event invite, each with someone brand new, land in the right place.
- A returning person gets in with no name screen.
- Wrong code, expired code, no signal.
- Leave for the mail app and come back: still on the code screen.
- VoiceOver: each box is named, errors are read out. Largest text size: nothing is cut off.
- The new preview card shows in Messages.

**Low priority, never a gate (Dan, 2026-12-23): DuckDuckGo on a phone.** Craig's browser. One quick look by hand once the welcome screen is built: open an invite link, sign in, join, add an item. It isn't in the harness or the nightly, and it never holds up a build or a promotion. It matters less once there's an app, but a first link still opens in whatever browser someone uses.

**Done when** someone who has never seen the app goes from a tapped link to a first item without help, while Dan watches and says nothing.

## 17. Not in this

Trying the app before signing up · introducing meal planning · self-serve merging · the sign-in address move · passkeys · texting outside the US and Canada · events shared across apps (`IDEA_event_across_apps`).

## 18. Settled, 2026-12-23

- One spot on Home, one thing at a time: invite, then email, then Staples, then Ask. Each stays as a small card until it's swiped away or a new one replaces it.
- The invite clip has an Invite aboard button.
- We can drop any clip we don't need.
- Home says "your list" to someone on their own, and offers the invite link only after one finished shopping trip.
- Short codes for the app, long codes to get into a place.
- The Terms and Privacy line.
- The order: Slice 0 settings now, Slice 1 after account deletion, then Slice 2, then Slice 3 with native.

**Left for Step 0:** whether a required first name in Clerk works as section 4 describes. It doesn't change what people see.

**Related:** `SPEC_account_deletion`, `SPEC_home_calm` Amendment 3, `SPEC_logbook`, `SPEC_one_list` R10 and R12, `SPEC_durable_invite_hold`, `SPEC_solo_start_experience`, `SPEC_events` E8 / E9, `IDEA_event_across_apps`.
