# OurProvisions pricing — tier model 1.0 (DRAFT direction, not built)

**Date:** 2026-12-11 · **Status:** Draft 1.0, accepted by Dan as direction. Licensing switches on with the mobile app (App Store) launch. Supersedes the open notes in `PRICING_direction_2026-11-23.md` where they conflict.

## Rulings
- **Events are free for everyone during the preview.** No billing exists. Events go to prod free; allowances begin counting only when licensing launches, and nothing hosted during the preview is charged.
- **Licensing arrives with the mobile app launch** (the same moment Incubate mode becomes Scale mode).
- **Fleet rule holds:** you pay to host; being invited or joining is always free, on every tier, without limit.

## Tiers (names internal; customer-facing names TBD in a brand session)
| Tier | Hosted households | Adds | Events included / yr |
|---|---|---|---|
| Free (Provisions) | 1 (your own) | the list, unlimited members | 1 |
| Good | up to 3 | inviting others to your households | 2 |
| Better | up to 5 | meal planning, hosting events | 6 |
| Best | up to 10 | everything, AI-powered | 12 |

Extra events: **$1.99 each**, any tier.

## Counting rules (for the billing spec)
- Limits count **hosted households**. Members per household stay generous on every tier.
- **Events never count toward the household limit** (in code an Event is a household with a date window; the counter must exclude them).
- An event is **counted at creation**. Deleted before its start date → returned to the allowance.
- The included allowance **resets on the subscription anniversary, no rollover**. Purchased events **never expire**.

## Open (not decided)
- Price points per tier (earlier thinking: Household ~$9.99/yr; Intelligent $19.99–$39.99/yr).
- How much healthy-choice nudging each tier gets. Recommendation: a light rule-based version on every tier (flag ultra-processed, suggest a swap) so the mission isn't Best-only; Best keeps the model-powered parts (taste learning, menus, Ask, receipt reading).
- Whether Free's included event is per year or one-time.
- Customer-facing tier names (Velayo voice).
- Whether the preview shows a "Free during preview" line in the host's create flow (not in this promotion; with the licensing build).
