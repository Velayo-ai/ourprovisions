Reported: 2026-12-24 21:29 ET · dev 0fde44b · main b1f1844 · re: one wrap-up, the read-back after Dan's phone check on prod · prompt dc30545

**The promotion is complete. Dan's phone check on prod passed ("very smooth"), and the read-back is clean: each of the two wrap-ups has one trip record with the right item count and one closed cycle.**

Test Households_test on prod, select only, everything since 21:21 ET:

| wrap-up tapped (ET) | cycle | trip_records rows | items in the record | cycle closed (ET) |
|---|---|---|---|---|
| 21:27:28 | 89c3111c | 1 | 3 | 21:27:29, once |
| 21:28:39 | c4b2ff88 | 1 | 1 | 21:28:40, once |

- No other cycle was opened or closed there since 21:21, and none is open now.
- The items agree: three were bought and cleared by the first wrap-up, and the one added back was bought and cleared by the second. None is left on the list.
- Dan reported the check as "all three steps".

Live: main b1f1844, dpl_Gk4NqKtwSFC3yStan9NnktaX1kW2, main.94d6a0f1.js. Rollback: Instant Rollback to dpl_87VtnsgycCqBjRdUcxzv6fis7dZN. Nothing is owed on this promotion. SPEC_one_wrap_up moves from active/ to built/ at the next SESSION END.
