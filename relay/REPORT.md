Reported: 2026-12-14 20:36 ET · dev 0d0aaa4 · main 6cb3f51 · re: Home copy nits ("n more event(s)", "Change meal")

**Two Home copy changes are on dev (0d0aaa4); prod is untouched (main 6cb3f51).**

- **Countdown card:** the extra-events link reads "1 more event" / "2 more events" (was "+2 more").
- **On Deck card:** the swap button reads "Change meal" (was "Switch"). It's the same button and does the same thing.

No walk read the old text. meal-auto-add taps the On Deck button by its class, and household-events-walk only checks that the link is absent. Jest:
- oneAdd.test.js now expects "Change meal" and checks that "Switch" is gone.
- A new EventCountdownCard test covers 0, 1 and 2 extra events.
- One code comment in rum.js was updated; it still tracks the button by its class.

**Checks (Incubate mode, phone view, local builds, house lock held and released):**

| Build | Check | Result |
|---|---|---|
| Events (main.e7a36d4c.js) | Jest, Events off / on | 1689/1689 each |
| | household-events-walk | 119/119 |
| | events-walk | 52/52 |
| One add (main.2d3210d2.js) | Jest, One add off / on | 1689/1689 each |
| | meal-auto-add | 31/31 |
| | home-card | 16/16 |
| | polish | 17/17 |
| | meal-sections | 15/15 |
| | new-meal | 14/14 |
| | meal-confirm-timing | 13/13 |
| | week-card | 6/6 |

**Deploy:**
- Pushed dev 687ec8b → 0d0aaa4; the pre-push range showed only 0d0aaa4.
- Vercel dpl_Disjdqk3z9nKTEwQn7xX9H3vpGMA is READY. dev.ourprovisions.velayo.ai serves main.d9210b0f.js.
- What the served bundle contains:
  - "Change meal" ×1 and " more event" ×1; no "Switch" button text.
  - 0d0aaa4 ×2; op-events:on.

**Owed:**
- Dan's phone check: whether "Change meal" fits beside the primary button or wraps.
- Still open from earlier: the 687ec8b first-tap keyboard and the prod Home polish check.
