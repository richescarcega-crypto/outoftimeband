# PHOTOS-PRIVATE: the band's pictures of its real members leave the public repository (Dec 24)

**Approved:** the bandleader, "level 1": from now on only, free (Spark plan), **no rewrite of Git history**.

**Status:** built and tested on local emulators with a fictional band and fictional stand-in pictures. **Nothing is
live.** The live site keeps serving the old files until the next publish (with the bandleader's yes), and the files stay
in Git history (see §6).

## 1. What was public

The original app (r968) bundled its pictures as files at the root of this public repository, so anyone could open them:

| Files | What they show | Where the original app used them |
|---|---|---|
| `band_image_01.png` … `band_image_20.png` | the band's real members, painted into stage and city scenes | Home: the rotating band photo (Home ⋮ → Band Image) |
| `band1.png` … `band15.png` | the same members as a group | the band group picture (Band and Chat) |
| `band_group_chat.png` | the same members on a beach | the band chat picture |
| six root `.png` portraits (one per musician) | each real member on stage | Chat and Mates portraits, the name picker |

Each of the 42 was checked by eye. All show the band's real members (stylised, but recognisable likenesses). Copies were
also in 30 audit screenshots (`docs/audit/2026-11-29-app-audit/samples/{homelayout,homelogo,homereminders,migration,upgrade}`)
and the staging app icon (`staging/icon-staging*.png`, the band in front of a STAGING banner).

**Checked and left as they are (not real people):** `contacts-portrait.webp` (a generic cartoon trio), the GigLine brand
art in `brand/`, the test pictures in `workspace-proof/browser/fixtures/media/`, the tutorial posters and cast (fictional
bands). `logo.jpg` is the band's logo (no people).

**Checked, not moved, needs a decision (§7):** the flyer templates `oot_flyer_square_*`, `oot_flyer_story_*`,
`flyer_disco_square_r463.png` and `oot-art/flyer-05-*` also paint the band's members. They are the band's promotional
posters, made to be posted publicly, and the flyer editor offers them to the band; and many flyer screenshots in
`samples/flyer*` and `samples/ootart` show them.

## 2. Where the pictures live now

- **In the band, privately:** `bands/{b}/media/{id}` + `bands/{b}/mediaData/{id}__…`, the same store the app already uses
  for a band's photos, logo and portraits (`js/oot-media.js`). The database rules let only the band's **active members**
  read them: not another band, not a removed member, not anyone signed out (rules R15.3, R15.3b). Each stored part is
  under 1 MB (the tool checks). Cost: free (Firestore on Spark; about 42 pictures × 2–3 parts).
- **On the bandleader's PC, outside the repository:** `~\oot-private\band-images\` (the migration tools read them from
  there: `--images-dir`, or `OOT_BAND_IMAGES_DIR`). `oot-private/` is gitignored.
- **Tests** use fictional stand-ins with the same names and sizes (`workspace-proof/browser/fixtures/stand-ins/`): the
  test server answers a request for one of the old names with its stand-in, and the migration tests copy stand-ins.

Picture ids in the band: `r968-home-01` … `r968-home-20`, `r968-group-01` … `r968-group-15`, `r968-chat`,
`r968-portrait-1` … `r968-portrait-6` (the switch-over copy already uses `r968-home-09` and `r968-portrait-N`; the tool
leaves those as they are).

## 3. The app

- **In a band (everyone on the live site since accounts went on):** Home shows the band's own photo; Mates and Chat show
  each musician's own portrait; the band chat shows the band's logo. All come from the band's private images, with the
  initials (or the band logo) when there is none. **Changed:** a band no longer fetches a bundled picture behind its Home
  photo (it used to download `band_image_10.png`, hidden); "Share band image" shares the band's own Home photo.
- The 41 pictures the tool adds show up in **Home ⋮ → Change band photo → Choose from band images** (Band photo · From
  the original app), so the bandleader can still pick any of the old Home photos or group pictures, privately.
- **Without a band** (the original no-sign-in page, no longer served): the lists of bundled pictures are empty; Home has
  no photo, portraits fall back to initials, and the band chat shows the logo.
- Nothing in the app loads the removed files any more (unit test PP2).

## 4. The migration tool (local only)

`workspace-proof/migration/band-images-private.mjs` copies the pictures from the private folder into a band's private
images with the app's own encoder. It refuses anything but a local emulator and a `demo-` project.

```
node workspace-proof/migration/band-images-private.mjs dry-run  --project demo-… --band <id> [--images-dir <folder>]
node workspace-proof/migration/band-images-private.mjs apply    --project demo-… --band <id> --plan <fingerprint> --undo <file.json>
node workspace-proof/migration/band-images-private.mjs rollback --project demo-… --band <id> --undo <file.json>
```

- **Dry run:** what it would add (Home photos, group pictures, the chat picture, portraits; what the band already has;
  what the folder lacks) and a plan fingerprint. Writes nothing.
- **Apply:** refuses if the band or the pictures changed since the dry run; saves an undo file first; adds each picture
  in one batch (its record and its data together); links a musician moved from the original app (`r968Id`) to their
  portrait only if they have no profile photo of their own. A second run adds nothing.
- **Rollback:** removes every picture the apply added and puts the profiles back exactly.
- Proven on the emulator with the fictional band Lantern Street and stand-ins (`test/band-images-private.emulator.test.mjs`
  BIP1–BIP4): 41 added, each part under 1 MB, 1 portrait linked (a musician with their own photo kept it), rerun empty,
  rollback leaves the band byte-for-byte as before.

The switch-over tools (`live-copy.mjs`, `rehearse-offline.mjs`, `migrate-r968.mjs migrate`) now read Home photo 9 and the
portraits from the same private folder (`--images-dir`), never from the repository.

## 5. The bandleader's steps (on the PC)

**Once, after pulling this change** (the pull removes the 42 files from the PC's copy of the repository; Git history
still has them, and this copies them from there into the private folder, outside the repository):
1. `git pull` as usual.
2. From the repository folder:
   ```powershell
   node workspace-proof\migration\band-images.mjs copy-out --from-commit 241957f
   ```
   **Success:** `Copied 42 of 42 pictures to C:\Users\…\oot-private\band-images`. Nothing is uploaded anywhere.

**At the next publish (needs his yes), in this order:**
1. **Rules:** nothing to deploy. The live rules already keep `media` and `mediaData` to the band's active members.
2. **Publish** as usual (PUBLISH.md). The published copy no longer has the 42 files (only tracked files are published,
   and `publish-live.mjs` now refuses a copy that carries one of them). From then on the live address answers 404 for them.
3. **Put the pictures in the live band, privately** (only if he wants the old pictures available in the app):
   - Simplest, no tools: on his phone, Home ⋮ → Change band photo → Choose a photo, for the ones he wants; each
     musician's portrait from Mates (his own, or a musician who hasn't joined yet).
   - All 41 at once: the tool above is local only today. A live run needs a reviewed live mode (the same guards as
     `live-copy.mjs`: read-only dry run, typed confirmation, a short-lived write key) and his yes. Ask for it when wanted.
4. On a phone: the band's Home photo, Mates portraits and Chat still show; `…/band_image_10.png` at the live address is 404.

## 6. What this does NOT do (his decisions)

- **Git history:** the 42 files remain in this public repository's history (and in forks or clones made before). Removing
  them needs a history rewrite (for example `git filter-repo`), a force-push, and asking GitHub to purge cached views;
  that was not approved ("level 1").
- **Making the repository private:** CODE-PRIVATE (a private development repository with a public site-only repository)
  hides everything in history at once, free on GitHub. His call.
- **Until the next publish** the live site still serves the files at their old addresses.

## 7. Open item: the band's flyer posters

The 31 flyer templates and `oot-art/flyer-05-*` paint the same members. **Recommendation:** treat them the same way in a
second step: store them as the band's private artwork (the flyer editor already reads band artwork) and remove them from
the repository, so the band keeps every poster but strangers can't browse them; the finished flyers the band chooses to
post stay as public as the band makes them. Needs his yes because it changes the flyer editor's template list.
