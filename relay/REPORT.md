Reported: 2026-12-18 09:05 ET · dev 12ebb69 · main 5271d0d · re: migration 101 (built-in labels refused), push

# Migration 101 pushed to dev

On Dan's yes, dev went from 0d0c996 to 12ebb69 with three commits: 09dd210, b9a5af0 and 12ebb69.

- Vercel deployment dpl_3oP5MYpgatSW26pecjFginkXQkWG is READY.
- dev.ourprovisions.velayo.ai serves main.0bf9b889.js. That bundle carries sha 12ebb69 and the built-in line.
- No preview reruns (Incubate mode), because every walk passed locally after one labelled rerun.
- Main and prod are untouched. The prod copies of 100 and 101 are not applied; they go in that order.
- Still open: MealSheet's own new-category field files the item under whatever is typed, unchecked.
