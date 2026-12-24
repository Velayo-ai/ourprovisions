Reported: 2026-12-24 04:50 ET · dev 93a44b2 · main e5a98c8 · re: Dan: why TD and DH are no longer both in "Test Household" on dev

# Nobody was removed. They are in two different places with nearly the same name.

Dev only, selects only, nothing changed. Times are UTC.

| Place | id | Made | Made by | Members, removed ones included |
|---|---|---|---|---|
| Test Household**s** | 28ad9ec5-b610-4792-9bcf-26e24d20f950 | 2026-12-18 14:35:04 | DH (Dan Holmes) | DH only, owner, joined at creation, not removed |
| Test Household | 03191341-7246-463e-859b-424fa94bbb8a | 2026-12-20 04:59:33 | TD (Test Dan User) | TD only, owner, joined at creation, not removed |

**Of the three choices: a different place open.** Not a new account, not a removed membership. Neither place ever had a second member, so there is no end date to report.

Why a removal is ruled out:
- Leave, remove member and delete place all keep the member row with a deleted_at. Neither place has one, and neither DH nor TD has had any member row ended since 12-18.
- Neither place has ever had an invite, and all its items, carts and sessions are its owner's.
- Only 104's functions erase member rows outright. account_deletions has 0 rows and no users row has been deleted since 12-20. (The live delete-account function has only done dry runs.)

**Madbury_Dev is intact** (faadd8be…): DH owner since 06-28, TD member since 08-17, Cisco Dan member since 12-07, all live. Its one ended row is an old test user, removed 2026-06-29.

**DH and TD share now:** Madbury_Dev, Sacandaga_Dev, BVI - Sailing_Dev, and the event Christmas Eve 2026.
**Last "Test House" they shared:** B2 - Test House (629ea3ef…), DH in 08-03, TD in 08-03. The place and both rows ended together at 2026-11-06 04:37:12, which is what deleting the place in the app does (only its maker, DH, can). Seven other test places DH or TD made ended within the same minute or so.

**Every place each account is in now**
- DH (99074ecb…, account made 06-15): Madbury_Dev, Sacandaga_Dev, BVI - Sailing_Dev (all made 06-28), Test Households (12-18); events Golf Weekend Spring 2027, Thanksgiving 2027, Christmas Eve 2026 (12-06).
- TD (5dcf6d82…, account made 06-16): My Test Household (made 06-27), the three _Dev places, Test Household (12-20); events Christmas Eve 2026, Event 3 (12-11).
- Both have a sign-in id.

**Accounts made since Dec 22:** the harness's guests, and one other: **VelDan Holmes** (fdcc9b20…, 2026-12-23 22:33:35, a velayo.ai address, own place "VelHome" made the same second). It looks like a second account for Dan. It was never in Test Household(s) or Madbury_Dev.

**Other similar names, still live:** "My Test Household" (TD alone, 06-27) and "Cody Test House" (harness, 11-11). About 25 older "Test House…" places, all deleted by 11-06.

How TD was identified: the only account with those initials in Madbury_Dev. Other Test Dan accounts from August exist; none was in either place.

**Promotion:** nothing here points to a fault in 93a44b2. Stage 3 is held until Dan has read this. The gate is still running (calm green 8/8).
