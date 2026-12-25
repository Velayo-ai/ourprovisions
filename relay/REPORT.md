Reported: 2026-12-25 00:11 ET · dev d66d568 · main b1f1844 · re: Dan's messages of 2026-12-24 (Edit place save, item names on Home, event dates; dev only)

# On dev: Edit place saves only your changes, item names as listed, event dates checked together

Three commits on top of 61b2617 (help links and the place name, reported in 06b0a94). Live dev is `main.1ac20821.js`. The nightly clone is on d66d568. Prod is untouched.

## What changed
- **Edit place (51c00d9).** Save sends only the fields the person changed since the sheet opened, name included. A photo saved from an open sheet no longer puts back a name someone else has just changed.
- **Item names on calm Home (8f533cd).** The list line shows every item name exactly as the List does, catalog items and the household's own alike. This replaces the lowercase rule of 24c8271. `calmCatalogName` and `isTyped` are removed. So is the capital added at the start of the line, so an item typed "oat milk" stays "oat milk" when it comes first.
- **Event dates (d66d568).** Dan asked whether an event could end up finishing before it starts. It can't: the database and the server function both refuse it. But both days are always sent together, so a phone up to 30 seconds behind could undo the other person's change. Save now reads the current days, adds this person's change and checks the two together. If they cross, the sheet says "It ends on or after the day it starts." and nothing is saved.

## Checks
- **Before the push:** Jest 2121/2121 in all five modes, and 24 of 24 walks with no reruns.
  - The walks ran on 8489156. The pushed head differs from it by one test file, so only Jest ran again.
  - On 8489156 one Jest test failed in every mode. It looked for the exact lines of the old event-dates code. It now checks the same promises in the new code, and that the crossed-days check comes before the save.
- **New walk checks:**
  - place-rename step 4: Edit place open on one phone, the place renamed on another, a photo saved on the first. It failed on the old code, where the old name came back, and passes now.
  - event-dates (new walk): both people's days stay, a crossed pair shows the message and saves nothing, and a rename alone sends no days.
- **After the push, on live dev:** place-rename 14/14, event-dates 8/8, calm-home 79/79, no reruns.

## Dan's phone walk (dev, about 5 minutes; replaces the one in 06b0a94)
1. **Help links.** Open Profile and tap each of the three under Help. The velayo.ai page opens, and you can get back to the app.
2. **Offline.** In airplane mode, tap Privacy policy in Profile. It says "Needs signal for now" and nothing opens. Turn airplane mode off.
3. **Place name.** With two phones on the same place, rename it on one. The other's header changes within about 30 seconds. Rename it again and open Places on the other: the new name shows at once.
4. **Edit place.** Open Edit place on phone 1 and leave it open. Rename the place on phone 2. On phone 1, pick a photo and Save. The photo is there and phone 2's name stays.
5. **Item names.** With one to three things on the list, add Bell Peppers last. Home says "Bell Peppers", as on the List.
6. **Event dates.** Open Edit event on phone 1. On phone 2, move the end day later and Save. On phone 1, move the start one day later and Save. Both changes stay.
7. **Signed out.** Sign out. "Privacy · Terms · Support" sits under the buttons. Tap one.

## Left as they are
- Shared recipe links have no Privacy, Terms and Support line. It goes on that page with the "Report this" work (Dan).
