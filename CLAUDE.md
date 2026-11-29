# Project guidance

## Work from the whole customer task

Before calling a change done, walk the full task a real musician or bandleader would do.
- **Start from:** how they get there, with no seeded users, roles or records.
- **Finish at:** what their bandmates see on their own phones.

Discover adjacent gaps proactively, then:
- Fix the ones inside the slice.
- Record the rest in `docs/audit/2026-11-29-app-audit/CHECKLIST.md`, with who gets stuck and how a fix would be proven.
- Keep [ROADMAP.md](docs/audit/2026-11-29-app-audit/ROADMAP.md) current when a finding changes the plan.

In tests and reports, name every shortcut a customer can't take:
- seeding data
- injecting sign-in or config
- calling functions through `page.evaluate`

Keep production, billing and live band data untouched. Develop on the assigned branch, use local emulators and fictional bands, and run the full suite on the committed version before reporting it.
