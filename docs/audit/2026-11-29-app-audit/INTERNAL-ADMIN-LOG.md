# Internal administration log

Changes to the beta administrator's own tools and platform settings: the Beta Dashboard, beta approvals, who may
start a band, and similar. **Never shown in the app's What's New** (which is for bandmates; WN-1).

This file is in the repository, which is public: record what changed and why, never account ids, email addresses,
band codes or anything else private. Private details stay in `~/oot-private` on Rich's PC.

| Date | Change | Where it shows | Proof |
|---|---|---|---|
| 2026-12-05 | Beta Dashboard access re-checked: only the account with a `betaAdmins` record (made in the Firebase console) reads cross-band usage, beta answers, feedback and beta bands' rosters; band owners and musicians are refused, including from the browser's developer tools. No rule change was needed. | Home ⋮ → Beta Dashboard (administrator only) | Rules test R25 (with a mutation check), browser story DA1 (SEC-5) |
| 2026-12-05 | Starting a band needs approval: a `bandStarters` record per account, made in the Firebase console. | The "Starting a band is by invitation for now" screen for everyone else | R24, UPG6 (SEC-1) |
| 2026-12-10 | Starting a band no longer needs approval: any signed-in account starts up to 3 bands (counted in `bandStarts`). A `bandStarters` record now lifts that cap for an account. Work branch; the live rules change waits for Rich's approval. | "You've started 3 bands" on a fourth Create my band | R24, UPG6 (BAND-START-OPEN) |
