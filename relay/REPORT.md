Reported: 2026-12-23 09:59 ET · dev cec6716 · main e5a98c8 · re: calm Home on dev, the post-push walks (follow-up to 3384e77)

Pushed to dev without asking (Jest only, harness change, verdict PUSH): cec6716.

**The post-push on 9a26986** ran 16 walks against dev, which now has calm on.
- **13 were green:** ask-offline ×2, meal-auto-add, checkoff-jump ×2, header-top ×2, list-scroll, meal-head, item-head, sheet-keyboard, wagon, shop-burst.
- **Three were red:**
  - events-walk: phone 49/52, desktop 50/52.
  - household-events-walk: 103/118 in both views. It's quarantined.
- **Cause: the walks, not the app.** They read today's Home markup: the countdown card and the list card's `.deck-status`. On calm Home those are the "Coming up" and "Shopping list" sections, and by SPEC_home_calm C6.3 they differ:
  - one caps line, "IN 5 DAYS · MONDAY, DEC 28" ("DAY 2 OF 3" alone while it runs);
  - "Open event list" in place of "Open list";
  - the Shopping list always first.
  
  None of these walks had a calm branch; the calm set doesn't run them.

**Fix (cec6716).** Both walks now read calm Home when the root carries `op-calm-home:on`. Today's Home is read exactly as before.
- events-walk's empty-list line may read "All set." for a house that shopped this week.
- household-events-walk's E26 reader returns the same shape, with calm's expectations.

**Labelled rerun on dev:**
- **events-walk: 52/52 on phone and desktop.** That includes the phone's "Create and invite … Invite aboard", which had been a timing miss.
- **household-events-walk on phone: 112/113.** Every E26 check passed on calm Home. The one miss was `net::ERR_SSL_PROTOCOL_ERROR` at the walk's final page load.
- **household-events-walk on desktop:** the same TLS drop at 9/10, before E26.
- Both drops are recorded as machine fails. The walk stays in quarantine.

**Owed:** Dan's phone look at calm Home on dev.
