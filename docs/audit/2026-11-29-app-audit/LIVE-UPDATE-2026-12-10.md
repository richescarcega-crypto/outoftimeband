# Live update, Dec 10 (published Wednesday evening, Dec 9 PST)

**Candidate:** `8df8123` on `claude/peaceful-maxwell-hw7kjr`. All 10 staging checks passed (unit, rules, closed production rules, switchover, browser-1 to browser-8), and the owner tested it on staging (7be38ea/8df8123) on his Galaxy.

## What was done, in order (by the owner, on his PC)

1. **Database rules (live):** `production/firestore.r968-closed.rules` from `8df8123` (blob `36a641c`) deployed with `--config production/firebase.closed.json`. "Deploy complete!" The compiler printed three existing warnings (unused function, variable names), not errors.
   - New: musicians' plain payouts with an equal-share lineup only; Ask to be paid back (own requests, waiting, $0.01–$100,000); How to pay me (own handles, readable by the person and owners/admins); Cancel rehearsal keeps the event marked canceled.
   - Known gaps, open as PAY-RULES-GAPS in CHECKLIST.md.
2. **Build:** `production/build-live.mjs` from `8df8123`: 60 links versioned `?v=8df8123`, What's New 21 notes dated 2026-12-10.
3. **Publish (live):** Pages `b9ddd15..c49db6a` on `main`.
4. **Cloudflare lyrics helper:** not pasted tonight (code unchanged since Dec 9; only song tempos depend on it).

## Rollback points

- App: Pages `b9ddd15` (commit-tree rollback in LIVE-UPDATE-2026-12-08-2.md).
- Rules: `7529a9f` (Firebase console history → Revert, or deploy that commit's closed rules). Roll the app back first.

## After publishing

- `js/oot-release-notes.js`: the release is committed as `2026-12-10`.
- Phone check on the live app: passed. The owner's Galaxy, 11:22 PM PST, shows What's New "December 10, 2026" with the new notes (no staging tag).
- Band text: Thursday, after the re-recorded tutorials are published.
