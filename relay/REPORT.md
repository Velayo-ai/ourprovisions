Reported: 2026-12-23 17:38 ET · dev de47a48 · main e5a98c8 · re: Dan: refile SPEC_welcome_and_sign_in from d253d6a; two DECISIONS rows; the dev Clerk password note

**Done, pushed to dev `de47a48`** (Markdown only; Jest 2070/2070; pushed without asking under Fast-dev, docs only).

- **`SPEC_welcome_and_sign_in` refiled** in `docs/specs/active/`, exactly as on handoff `d253d6a`, plus one change. Section 10's password row now says signing back in by code **passed on dev** (Dan, 2026-12-23), where it said "not reported yet". New since the first filing:
  - W11: no app icon on screens;
  - the Velayo mark beside the account line;
  - "Home for someone on their own";
  - the Clerk settings marked done;
  - the Plan row reads Hobby.
- **DECISIONS (2026-12-23), two rows:**
  - The app icon is never a picture on a screen: use the wordmark.
  - Home shows "Invite your household →" only after one finished shopping trip. The link stays off while the invite clip or card is on Home; inviting is never blocked; someone alone reads "Let's build your list."
- **Dev Clerk password at sign-up is off.** Noted in ROADMAP's NOW block and `tools/harness/README.md`. `signin.js` signs the pool users in by password, so if tonight's nightly or any walk fails at sign-in, look at that setting first.
