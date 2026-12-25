Reported: 2026-12-24 21:46 ET · dev 0fde44b · main b1f1844 · re: the new Terms are live on velayo.ai, with the account deletion line fixed on Privacy and Support · prompt 3304827

**All three pages are live on velayo.ai, on Dan's yes, and match what they approved byte for byte. The email is Dan's to send; nothing was sent.** Nothing changed in ourprovisions.

- **velayo-web main:** 8a56d22, the same files as the approved commit cbf0426 (before: b52c237). Three files changed: terms, privacy, support.
- **Terms:** the text of handoff/velayo-web_terms.md at 3304827, word for word, in the privacy page's layout. Effective and Last updated: December 24, 2026.
- **Added by Dan in the same release** (they saw the before and after first):
  - Privacy, section 08: "You can delete your account from inside the app, or by writing to privacy@velayo.ai." is now "You can delete your account by writing to privacy@velayo.ai." Last updated stays December 24, 2026, the same day.
  - Support, "How do I delete my account?": "From inside the app, or by writing to privacy@velayo.ai." is now "Write to privacy@velayo.ai." The rest of the answer is unchanged.
  - No other page mentions deleting from inside the app.
- **When in-app deletion ships,** Privacy section 08, that Support answer and Terms section 13 change back together (Dan).
- **Live checks:** 375 and 1280 px, no sideways scroll, no errors, every link works, every email address is a mailto, no Stripe, no hello@, no braces, no January 10. Home, privacy, support and blog load; home and the blog index are unchanged.
- **The first production build failed.** Cloudflare's build of cbf0426 failed at 21:40; the site kept serving the old pages. Cause, from Dan's reading of the log: Cloudflare's API throttled it (code 971, Retry-After 55 seconds) while wrangler checked the Worker name; not the token or our files. Next time: wait a minute and retry the same build in the dashboard. The README note is on the velayo-web branch readme-build-retry, waiting for Dan's yes for main. An empty commit (8a56d22) started a new build, which passed; live by 21:46.
- **Rollback:** revert cbf0426, cafdb80 and ea1a0db on velayo-web main. For the Terms alone: cafdb80 and ea1a0db.
- **A detail for the design chat:** the prompt says the privacy page uses curly quotes. It uses straight ones; the Terms use curly, as asked.
