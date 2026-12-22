# SPEC — velayo.ai privacy policy rewrite + new support page

**Scope:** Velayo OS / Cross (company site `Velayo-ai/velayo-web`; describes OurProvisions)
**Date:** 2026-12-17 · **Author:** design chat · **Status:** **LIVE 2026-12-21**

**Shipped 2026-12-21** (prompt 2563f47): https://velayo.ai/privacy and https://velayo.ai/support, policy dated December 21, 2026. velayo-web main 8bfb33c (production build d81166c8), via the branch preview privacy-support-2026-12 and Dan's phone walk. The same change added .assetsignore (live served /.git/ until then), wrangler.jsonc with "previews": {}, one nav and footer on every page, AA contrast, and the README publish note.

**Why now:** App Store prerequisite (privacy policy URL + support URL), and the live policy (2026-03-23) is
**inaccurate**: it says we don't collect precise location (the app does), and names none of the processors.

---

## Payload (in `handoff/` on `origin/handoff`)

| File | Goes to (in `Velayo-ai/velayo-web`) |
|---|---|
| `handoff/velayo-web_privacy_index.html` | `privacy/index.html` (replaces) |
| `handoff/velayo-web_support_index.html` | `support/index.html` (new) |

The payload files are full, standalone pages styled to match the site (Cormorant Garamond + DM Sans, navy
`#020f1a`, teal accents). **Preferred publish:** keep the site's existing `privacy/index.html` shell (its
`<head>`, CSS, nav, footer) and replace only the content between the nav and the footer with the payload's
`.hero` + `.body` blocks, adding any CSS classes the shell lacks (`table`, `details/summary`, `.contact/.card`).
If the shell differs too much, publishing the payload page as-is is acceptable: it is self-contained.

After publishing, the two HTML payload files are **deleted from the airlock** (no lifecycle; the live copy
lives in velayo-web). This spec goes to `docs/specs/active/` until both URLs are live, then `built/`.

## Decisions (Dan, 2026-12-17)

| # | Decision |
|---|---|
| D1 | **Location: keep and disclose.** `startSession` (`useProvisions.js`) takes one GPS fix at trip start → `shopping_sessions.gps_lat/gps_lng`. Policy §03 says: once per trip, to learn the store, optional, no background tracking. The native app's permission prompt must give the same reason. |
| D2 | **Account deletion = real erasure of personal details** (name, email, Clerk account, location readings). Content added to a shared household stays with the household, **unattributed**. A sole member's household is deleted with them. This binds the in-app account-deletion build (NEXT) — `users.deleted_at` alone is not enough; personal fields must be erased, overriding "soft delete everything" for personal data. |
| D3 | **"We never sell or rent personal information, and don't share it for advertising"** — stated as a promise. The vision doc's Data Marketplace becomes **opt-in only, announced before it starts** (policy §13). |
| D4 | **Contacts:** `support@velayo.ai` (help), `privacy@velayo.ai` (data requests) — Workspace aliases on dan@, Send-as set, tested both ways 2026-12-17. `hello@` stays the general address. Velayo.com is not used. |
| D5 | **Mail:** the Stable virtual mailbox, 390 NE 191st St, STE 93618, Miami, FL 33179 (scanned). The registered agent (Legalinc, Newark DE) stays on D&B / Apple / state records only. |
| D6 | **Support promise:** a real person, usually within two business days. Privacy requests: within 30 days. |
| D7 | **Anthropic:** policy says Anthropic processes Galley / recipe-import data under commercial terms that don't allow training. Dan confirms once in the Console (platform.claude.com/settings/privacy → Development Partner Program shows **Join**, i.e. not enrolled) and keeps a screenshot. |
| D8 | **velayo.ai is monitored by Splunk Observability (RUM / user experience)** — disclosed under "Your visits to velayo.ai" and the Splunk row. Cookies + local storage disclosed; no advertising cookies. |
| D9 | Accounts 13+ (matches Terms). Kids appear only as names a parent types (e.g. who's cooking), kept in the household. |

## Data inventory the policy rests on (verified against dev `d88ab33`, 2026-12-16)

- **Clerk** — sign-in, name, email (`@clerk/clerk-react`).
- **Supabase** (US East) — all household data; storage buckets `meal-photos`, `item-photos`, `household-photos`, `gift-photos`; `shopping_sessions` incl. GPS; check-off sequence/timing.
- **Anthropic** — Edge Functions `meal-suggestion` (request + household catalog names) and `recipe-import` (text or ≤4 screenshots). Function logs carry ingredient names only.
- **Splunk RUM + session recorder** (`src/rum.js`, realm us1) — prod `maskAllText` + `maskAllInputs` true, Clerk/name exclusions, URL scrub; `household.id` uuid as the only identity stamp.
- **Vercel** (app hosting), **Cloudflare** (velayo.ai DNS/hosting, A records 104.21.7.173 / 172.67.187.244), **Mailchimp** (waitlist), **Apple** (store; IAP later).
- Showcase photos: public only when the author flips + shares (S46/S48). Notes household-only.

## App Store Connect (when the listing is built)

- **Privacy Policy URL:** `https://velayo.ai/privacy` · **Support URL:** `https://velayo.ai/support`
- **App Privacy answers** (must match the policy; revisit when the Expo app's SDKs are known):

| Apple category | Type | Purpose | Linked to user | Tracking |
|---|---|---|---|---|
| Contact Info | Name, Email | App Functionality | Yes | No |
| Location | Precise Location | App Functionality | Yes | No |
| User Content | Photos; Other User Content (lists, recipes, notes) | App Functionality | Yes | No |
| Identifiers | User ID | App Functionality | Yes | No |
| Usage Data | Product Interaction | Analytics, App Functionality | Yes (household id) | No |
| Diagnostics | Crash Data, Performance Data | App Functionality, Analytics | Yes (household id) | No |

No App Tracking Transparency prompt is needed (no tracking).

## Steps (Claude Code)

1. Get the payload: `git show origin/handoff:handoff/velayo-web_privacy_index.html` and `…support_index.html`.
2. Clone `Velayo-ai/velayo-web` (private; Dan's credentials) on a branch `privacy-support-2026-12`.
3. Publish per "Payload" above. Keep the canonical URLs `/privacy` and `/support` (folder + `index.html`, like `privacy/` and `terms/` today).
4. **Homepage footer** (`index.html`): add a `Support` link → `/support` beside Privacy Policy · Terms of Service.
5. Set the policy dates ("Effective / Last updated") to the actual publish date if it isn't 2026-12-17.
6. Show Dan the diff; **push only on Dan's yes** (velayo-web `main` deploys the live site; there is no dev for it).
7. Report on the relay.

## Verification

- `https://velayo.ai/privacy` and `https://velayo.ai/support` load (200), on desktop and an iPhone; text readable, no horizontal scroll at 375 px.
- Every `mailto:` resolves to `privacy@` / `support@velayo.ai`; `/privacy` ↔ `/support` cross-links work; footer shows Support on the home page.
- The policy no longer contains "precise location" as a thing we don't collect; it names Clerk, Supabase, Anthropic, Splunk, Vercel, Cloudflare, Mailchimp, Apple.

## Follow-ups (not this change)

- **In-app account deletion** must implement D2 exactly (NEXT, launch). The policy promises it "from inside the app".
- **Terms of Service refresh** — still names Stripe and `hello@`; Apple IAP / EULA terms arrive with licensing.
- **Splunk on velayo.ai:** if the site's recorder captures sessions, set `maskAllInputs: true` there (the waitlist email box).
- **Native app:** location permission string mirrors §03; re-check the App Privacy table against the Expo SDK list.
- A lawyer's read of the policy before the public App Store launch (recommended, Dan's call).
