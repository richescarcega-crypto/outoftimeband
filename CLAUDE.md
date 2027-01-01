# Project guidance

## The main goal (the bandleader's words)

"Build a premium polished band management app that is so good, bands and bandleaders will be willing to pay a subscription to use it." Every decision, and every trade-off between speed and quality, serves this. Polish wins over speed.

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

## Keep building; never wait (the bandleader's rule, Dec 21)

"Keep building towards our goal. Don't wait for me. If something needs my approval, keep working on other items."
- When an item needs the bandleader's approval (publishing, database permissions, spending, legal, visual changes outside the
  asked area), ask once, clearly, and move straight on to the next item on the priority list.
- Never stop work just because a reply hasn't come. Pick up the approved item when the answer arrives.
- The approval gates themselves don't change: still nothing goes live, no rules change and no money is spent without a yes.
- **No down time (hard rule, Dec 21):** "keep building and testing... if you need my approval... while waiting, keep building and
  testing what can continue to be built or tested. no down time." While CI runs, a publish deploys or an answer is pending,
  start the next buildable or testable item in the same turn; never sit idle waiting on a run.

## Design team reviews (the bandleader's rule, Dec 22)

When a review goes to the design team, every designer covers ALL areas of the request independently (no splitting the
areas between them). Bring back each designer's full viewpoint, compare them side by side, and recommend the best one or
a combination.

## Bring the best answer first (the bandleader's rule, Dec 29)

"Can't we make it a rule that you come up with all the good ideas and stop giving me simplistic solutions." The
bandleader shouldn't have to supply the better process or the better idea after seeing the work.
- Before showing anything, ask: "What would an expert in this field do next, and what will the bandleader ask for when
  they see this?" Do that first, then show the result.
- Never hand over a round of raw options to pick from. For design or any big choice: several independent makers, then
  fresh experts who had no part in it judge them, then the best of all is combined into one, checked again and fixed.
  Show that one finished answer, what came from where, and only the choices that are truly the bandleader's.
- Look past the first workable answer. Name the stronger idea even when it is more work, and say what it costs.
- When the bandleader does improve on something, don't praise the idea: do it, and write down here what was missed.
- Missed on Riffley's questions (Dec 31): screens in one series must share one layout, one input box, one way to skip and
  one way to move on; ask for every box up front instead of listing what's missing later; read every button aloud, and if a
  bandleader wouldn't say it, reword it.
  - Missed Dec 30 (549): asked to direct people to the assistant, we put a whole talk-and-type card inside every form.
    A link was enough: logo, a plain phrase saying what it does, one tap to the page that already exists. Reach for the
    lightest thing that does the job, and use a page the app already has before building a second one.
  - Missed Dec 30 (552): the assistant's question sat below the words, blue on blue, under a button still offering the step just
    taken. When the app waits for an answer, that question is the page: first, in its own colour, with nothing else to tap instead.

## Riffley's logo is locked (the bandleader's rule, Dec 30)

"Lock it in so it never changes." The logo is version 5D: the guitar R in its navy box, with "Riffley" and "AI Assistant" centered
beside it. Never redraw, recolor, respace, crop or stretch it, and never put a second big R next to it. Use the files in
`brand/` (`Riffley-dark.svg`, `Riffley-light.svg`), always whole: never leave off "AI Assistant", even where the words beside it
say it too. `riffley-logo.unit.test.mjs` fails if a file changes. Only the bandleader, in their own words, can unlock it.

**The Riffley link on forms is locked too (Dec 30, "yes, lock that in"):** the whole white logo (`Riffley-dark.svg`, 99x40), then
only the words "Auto-fill form" and the arrow in gold `#ffdd55`, on Electric blue `#1f6bff`, in dark and light mode, the same on
every form. Don't change its words, colors or logo without the bandleader's own words.

## Say when you're not the right tool

If a request needs something you can't do well here (for example painted or photo-real artwork, video or voice beyond what the repo's tools make, or anything needing an account or device you don't have), say so at the start. Name a better tool, then offer what you can do with its result. Don't hand over a weak substitute without saying it's one.

## Use a professional's judgment: better or worse comes first

- Before you build, ship or report anything, ask: does this make the whole app better or worse for the band? That question overrides finishing the task as written. Don't do work blindly.
- Look past the request at the whole project. If a change, even one that was asked for, would make the app look or work worse, stop and say so plainly. Recommend what you'd do instead.
- The bandleader drives the decisions. Bring them a clear recommendation and the evidence, then do what they choose.
- Change only what was asked. If a task names an area (for example "menus and sub-menus"), colours, backgrounds, cards, headers, borders and pills elsewhere stay as they are. Anything outside that area is a proposal: show pictures first and wait for a yes.
- Before a visual change goes to staging, compare it side by side with the live app, in dark and light, on every tab it touches. If it looks duller, flatter or less saturated than live, it's worse: don't ship it.
- **No accidental duplicates (the bandleader's rule, Dec 25):** "nothing should be duplicated unless it's meant to be, unless it makes sense." Before adding any control, entry point, button, menu item, notice or screen, check what's already on that screen and in the app. Two of the same thing on one page (two search boxes in Help) is a defect. This is a judgment call, not a blanket policy: keep a repeat when it truly helps (a shortcut where people actually look, the same action on a card and in its ⋮ menu) and say why. Don't delete useful repeats just to satisfy a rule.

## Tutorial videos: hard rules

The bandleader's video rules are hard rules, not suggestions. They live in
[TUTORIAL-STYLE.md](docs/audit/2026-11-29-app-audit/TUTORIAL-STYLE.md) under "HARD RULES", and the kit's checks
enforce what can be checked. Read them before scripting, filming or reviewing any lesson. When the bandleader
gives a new standing rule for videos, add it there (and a check where possible) in the same change.
