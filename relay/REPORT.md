Reported: 2026-12-23 15:29 ET · dev 1b7ee9d · main e5a98c8 · re: Dan "Yes to all three: set CLERK_ISSUER on dev, push the 104 branch and deploy to dev. Run the dry run once more"

**Done.**
- **CLERK_ISSUER** is set on dev (https://many-puma-34.clerk.accounts.dev, the public issuer).
- **Pushed:** origin/acctdel/104-draft at 0140fd3.
- **Deployed:** delete-account on dev, version 3, ACTIVE, verify_jwt false.

**The dry run as Harness A** (from its signed-in page, the token kept in the browser):
- 200: places 665, hand_over 1, leave 0, creator_moves 0, purge 664, content_switch true, already_deleting false, recent_check false, clerk_key_set false. The same as v1.
- The default (no dry_run flag) is the same dry run.
- A ~30 KB body (700 ids) → 200. v1's 16 KB limit would have answered 413.
- The template token, no token and a garbage token → 401.
- account_deletions rows: 0. Nothing written, nothing deleted.

**Still before a real run:** CLERK_SECRET_KEY on dev (Dan sets it; where: relay a37448e). The screens are not started.
