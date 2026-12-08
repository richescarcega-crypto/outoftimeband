# Finding and fixing a failing test quickly

The full suite takes about an hour in one go (about 15–20 minutes on CI, split in parallel parts). Most failures can be reproduced in one or two minutes. Use the full suite to confirm a fix, not to find one.

## When CI goes red

1. **Read the summary at the top of the run page.** "Failed browser tests" lists each failure with its error and file line.
2. **Start with the first failure in each file.** Tests in one file can share state: the MIG story runs MIG1 → MIG2 → MIG3 → MIG4 → MIG5 → MIG5b → MIG6 → MIG8. A later failure that reads "X did not finish… this failure follows from it" is a cascade. Fix X first.
3. **Find what changed.** Compare the last green commit with the first red one (`git diff <green> <red> --stat`). A failure in a test nobody touched usually comes from an app change elsewhere. For example, a new Home notice moved the Home photo.
4. **Reproduce only that test** at the red commit:
   ```bash
   cd workspace-proof && npm run test:browser:some -- browser/migration.browser.test.mjs --name 'MIG1|MIG2|MIG3'
   ```
   Include the steps the test builds on, as in that MIG3 example.
5. **Name the root cause before changing anything.** Write it down in one sentence, with the evidence: a screenshot, a measured size, or a value at the failing line.

## Rules for the fix

- **No longer timeouts** unless a measurement shows the work really takes longer. A wait for something that never happens (like b0802da's wait for matching shapes) only hides the cause.
- **Don't weaken an assertion** or turn a failure into a skip. If the check was measuring the wrong thing, measure the right thing with the same strictness.
- **Prove the check still catches a real problem** (a negative control). Break the thing it guards, for example by shifting the photo 10 %, and see it fail.
- **When a later test depends on an earlier one,** make it say so: `needs('MIG3', '…')` fails at once and names the cause.

## Before pushing

- Run the file you changed, then its group:
  ```bash
  cd workspace-proof && npm run test:browser:some -- --group home
  ```
  Groups: `home` (anything shown on Home; it moves the migration, layout and audit screenshots), `migration`, `songs`, `calendar`, `tutorials`.
- Then push. CI runs the full suite on the pushed commit and deploys staging only if everything passes.

## How CI runs the suite (about 15–20 minutes)

CI runs five parts side by side: the quick checks (unit tests, database rules, switch-over, the index.html size limit) and the browser files in four groups of about 15 minutes each. `scripts/browser-shard.mjs` splits them by the run times in `browser/durations.json`, keeping each file whole. Staging is deployed only when all five pass; a failing part doesn't stop the others. Run one group locally with `npm run test:browser:shard -- 2 4`. After adding or growing a browser file, refresh `browser/durations.json` from a full run so the groups stay even (a new file counts as 30 s; SHARD-U1 fails if groups drift more than 4 minutes apart). `npm test` locally still runs everything in one go.

## Shortcuts these tests take that a customer can't

Same as everywhere in this suite: accounts are created through the Auth emulator, the test build signs in with `?as=`, bands are seeded in the emulator, and some steps call app functions through `page.evaluate`. Each test file lists its own.

## index.html stays the same size or smaller

CI fails if `index.html` grows past its limit (in `.github/workflows/staging-checks.yml`). Put new features in a `js/` module and load it from the page. When code moves out, lower the limit to the new size so it can't creep back.
