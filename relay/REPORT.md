Reported: 2026-12-21 22:35 ET · dev 0515d21 · main 0597c8a · re: ourprovisions-landing "by VELAYO", Dan "yes merge"

**LIVE on ourprovisions.app: ourprovisions-landing main dc30adf** (fast-forward from 3134474; index.html + assets/css/chrome.css). Production deploy completed (Vercel 4vs3pHRp6D18H8VmELNrnq9q7pV2), serving about 20 s after the push.
- Live checks: the title and og:title "OurProvisions by Velayo — the list your household can trust"; "by VELAYO" linked to https://velayo.ai. Header 74 / 75 / 75 px at 320 / 390 / 1280; 15 / 24 px from "Come aboard" at 320 / 390; tap area 93×45; contrast 8.6:1 dark, 4.9:1 light; no sideways scroll.
- CSS revalidates on every load (max-age=0, must-revalidate), so returning visitors get the new header.
- Rollback, if ever needed: Vercel Instant Rollback on ourprovisions-landing to the 3134474 deployment, or a revert of dc30adf on main.
