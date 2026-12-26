Reported: 2026-12-25 21:49 ET · dev 0c62ed1 · main a15a8b7 · re: look-and-feel batch, SPEC_calm_list L9 to L13 (c48206a)

Pushed to dev without asking (look-and-feel rules: build, changed files' tests, no walks).

- L9, L10: the add sheet's rows are the name and the stepper. "On the list", the price and "Add price" are gone. Screen readers still hear "on the list". Swipe to Edit is unchanged.
- L11: the "added here" tag is off the screen, in Aisles and in A–Z. The event is still recorded as before.
- L12: "Where are you shopping?" until a store is set, then "Shopping at <store>". Tapping it opens the store prompt, as before.
- L13: text-size-adjust 100% on html (with -webkit-). Confirmed in the built CSS. Not checked on an iPhone.
- docs/specs/active/SPEC_calm_list.md replaced with the c48206a copy.

Ran: production build (all flags on), lint on App.js, 161/161 tests in the 5 related test files. No walks, no full Jest. The one-add and one-list walks still read the old wording; to update at "settled".

Not pushed: the trip fix (a trip ends with its list) is on the local branch fix/trip-ends-with-list, waiting for Dan's yes.
