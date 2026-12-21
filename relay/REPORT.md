Reported: 2026-12-21 17:39 ET · dev b7ed4a3 · main 0597c8a · re: PUBLISH SPEC_velayo_web_privacy_support — LIVE on velayo.ai · prompt 2563f47

Pushed to dev without asking: b7ed4a3 (docs only: the spec → built/). tier.js --pre-push verdict PUSH: Jest ×4, 1903/1903 each. Nothing for --post-push to run.

# LIVE: velayo.ai/privacy + /support (2026-12-21)

- **Shipped on Dan's "ship it"** after his iPhone walk of round 2.
  - velayo-web `main` fast-forwarded 7f8d127 → **8bfb33c**: the 5 walked commits plus the README publish note.
  - Production build **d81166c8** succeeded. PR #1 untouched.
- **Verification on https://velayo.ai: all PASS.**
  - /privacy/ and /support/ 200 (the bare paths 307 to the slash form); home, /terms/, /blog/ 200.
  - Every served page is identical to `main`.
  - 375 and 1280 px: no sideways scroll on home, /privacy, /support, /terms.
  - Nav: Story · Apps · Journal · Join, 14 px on phones, 6.23:1. Footer: Privacy Policy · Terms of Service · Support, 6.07–6.23:1. Date line 6.23:1. Placeholders 5.8:1.
  - Mailtos: privacy@ (7) and support@ (4) only. Provider table names all eight. Policy dated December 21, 2026; nothing says "we don't collect precise location".
  - **/.git/HEAD, /.git/config, /.git/index, /wrangler.jsonc, /.assetsignore, /.gitignore, /README.md: 404** on velayo.ai and www.velayo.ai, five passes each. One early /.git/config 200 was the old deployment still answering while the new one spread; it was 404 seconds later and has stayed 404.
  - Live has no X-Robots-Tag (indexable), as intended.
- **README publish note** in velayo-web: branch → workers.dev preview → checks → Dan's phone walk → main → re-check live.
  - It also says why `"previews": {}` must stay in wrangler.jsonc, and that .assetsignore decides what's public.
- **OurProvisions dev:** SPEC_velayo_web_privacy_support moved to docs/specs/built/ with a Shipped line (live URLs, the date, main 8bfb33c). The payload HTML stays on origin/handoff for the design chat to drop.

## Next velayo.ai round (Dan, queued, not started)
Journal pages (/blog/ index + every post):
- the shared nav (they have none on phones);
- the shared footer;
- the same contrast and letter-spacing fixes for "From the Harbour", "All posts", and the date and tag labels.

Same flow: branch → preview → Dan's walk → main.

Also still open from earlier rounds:
- /terms keeps its March 23, 2026 date, and still names Stripe and hello@ (the Terms refresh, a spec follow-up);
- home's hero line "Technology in service of a beautiful life" is faint and widely tracked on phones.

---
Earlier in this prompt:

# velayo.ai /privacy + /support: on a preview, not yet live

**Preview:** https://privacy-support-2026-12-sparkling-morning-e71c.daniel-l-holmes.workers.dev (served with `X-Robots-Tag: noindex`; not linked from the live site).
**Branch:** velayo-web `privacy-support-2026-12`, 3 commits on `main` 7f8d127, pushed on Dan's yes. `main` and velayo.ai are untouched (live /privacy still reads March 23, 2026; /support still 404).

## Before touching anything
Live home, /privacy and /terms were byte-identical to velayo-web `main` (CRLF aside), so the branch builds on what velayo.ai serves.

## The diff
- **3c85484** privacy/index.html rewritten, support/index.html new, home footer gains "· Support".
  - Shell-preserving: the site's own head, nav, footer and CSS kept; the payload's hero + sections mapped onto the shell's classes (`.page-header`, `.section`, `.section-number`); rules added only for what the shell lacked (provider table, FAQ toggles, contact cards).
  - Text and links are the payload's exactly (machine-compared). Dated **December 21, 2026**.
- **a0eb0d3** `.assetsignore`: the Worker serves the repo root, so velayo.ai/.git/HEAD, /.git/config, /.git/index and /wrangler.jsonc answer **200 on live today** (no token in the config; repo history may be downloadable). The file keeps .git, wrangler.jsonc, README.md and friends out of the upload. Live is fixed when this merges.
- **ac06d08** `wrangler.jsonc` in the repo: name sparkling-morning-e71c, assets ".", compatibility_date 2026-06-04, nodejs_compat, observability on (as production generates today), plus `"previews": {}`.
  - Why: the first branch build (32b060ec) failed. The token worked (Dan read the log); `wrangler preview` needs a config in the repo with a previews block, where `deploy` generates one. With the file, build 3a7e69f3 passed.
  - PR #1 (the bot's wrangler.jsonc, open since March) left alone, per Dan; it becomes redundant after the merge.

## Hosting finding (for the factory diagram)
- velayo.ai = Cloudflare Worker `sparkling-morning-e71c` (static assets), Workers Builds from velayo-web: `main` → `npx wrangler deploy`, other branches → `npx wrangler preview` (Wrangler 4.176.2, unpinned; no package.json in the repo).
- Preview URLs: `<branch>-sparkling-morning-e71c.daniel-l-holmes.workers.dev`, noindex by Cloudflare.
- The policy's Cloudflare row stays "Hosting for velayo.ai". No other host row.
- Mail: velayo.ai MX and SPF are Google Workspace.

## Verification on the preview: all PASS
- /privacy/ and /support/ 200 (/privacy and /support 307 to the slash form, as /privacy does live today); /terms/ 200.
- 375 px and 1280 px: no sideways scroll on home, /privacy, /support (headless Chrome).
- Every mailto is privacy@ (7) or support@ (4). privacy ↔ support cross-links present; home, privacy and support footers show Support.
- Provider table names Clerk, Supabase, Anthropic, Splunk, Vercel, Cloudflare, Mailchimp, Apple. Nothing says "we don't collect precise location".
- Served pages identical to the branch files.
- **/.git/HEAD, /.git/config, /.git/index, /wrangler.jsonc, /.assetsignore, /.gitignore, /README.md: 404.**

## Dan's checks
- **D4 done:** outside test mail to support@ and privacy@ both arrived.
- **D7 done:** not enrolled in the Development Partner Program; Console screenshot kept.

## Still to do
1. Dan's phone walk of the preview (card below). The merge to `main` waits only on this.
2. On his yes: merge to `main`, confirm the production deploy builds, re-run Verification on https://velayo.ai (plus /.git/HEAD → 404 live).
3. velayo-web README: "how we publish" (branch → preview → Dan's walk → main).
4. OurProvisions dev: spec → docs/specs/built/ with the live URLs and the date. Payload HTML stays on handoff.

## Phone card (iPhone, the preview URL above)
1. Open /privacy: reads cleanly at phone width, no sideways drag; the provider table fits.
2. Open /support: tap a question, it opens; the two email cards read whole.
3. Tap privacy@ and support@: Mail opens addressed correctly.
4. Home page: scroll to the footer, tap Support → the support page.

## Update: nav, footer and legibility (Dan's two fixes), commit 19bf402
- **Same nav on every page** (home, /privacy, /support, /terms): Story · Apps · Journal · Join. The legal pages gained Journal and now show the nav on phones, as home does (they hid it at ≤640 px).
- **Same footer links everywhere:** Privacy Policy · Terms of Service · Support. Journal left home's footer; Terms gained Support. The footer layouts themselves still differ (home: wordmark and © left, serif tagline; legal pages: stacked, small-caps tagline).
- **Contrast** (measured in Chrome from computed colour × opacity on #020f1a; before → after):
  - footer links 3.02 → **6.23:1**; date line on /privacy and /terms 3.02 → **6.23:1**
  - © 2026: 1.61 (home) / 1.87 (legal) → **6.23:1**
  - tagline: 2.56 (home, seafoam) → **6.07:1**; 1.87 (legal) → **6.23:1**
  - Colours: the site's text colour (rgba 200,221,232) or seafoam at 65%; separators at 40%.
- **Size on phones (≤640 px):** footer links, ©, legal tagline and date line 14 px, letter-spacing 0.3–1 px (was 10–12 px at 1–2 px); home's serif tagline 17 px. Desktop sizes unchanged.
- **Not changed, flagged to Dan:**
  - top-nav links 4.11:1, 8 px on phones on every page (home's existing mobile style);
  - footer VELAYO wordmark 3.53:1 (a logotype, exempt from AA);
  - the wordmark crowds STORY in the phone nav;
  - /terms keeps its March 23 date, and blog pages keep their own nav/footer.
- **Preview re-verified** (identical to branch): 375 and 1280 px all PASS, no sideways scroll; /.git/HEAD, /wrangler.jsonc 404; noindex.

## Update: phone nav and form placeholders (round 2), commit 7505820
- **Nav links, every page:** the text colour at 65% at all widths, 4.11 → **6.23:1** on #020f1a (5.77:1 against the lighter #0c1f30, worst case behind home's transparent nav).
  - Small screens: 14 px, letter-spacing 0.5 px (was 8 px at 2 px).
  - Phones (≤640 px): the VELAYO wordmark hides and the V mark stays. The four links fit on one row at 375 px: 69–75 px from the V to STORY, 18 px between links, 24 px margin on the right. No second row was needed; no hamburger.
- **Home waitlist placeholders** (First name, Last name, Your email address): 30% → 65% of the text colour, **5.8:1** against the field (worst case, over the waitlist glow); letter-spacing 2 → 0.5 px. Size still 11 px.
- **Desktop:** unchanged except the nav and placeholder contrast.
- **Preview re-verified** (identical to branch):
  - 375 and 1280 px all PASS, no sideways scroll;
  - footer and date-line ratios unchanged (6.07–6.23:1);
  - /.git/HEAD, /.git/config, /wrangler.jsonc 404; noindex.
- **Seen, not changed:** home's hero line "Technology in service of a beautiful life" is faint and widely tracked on phones.
