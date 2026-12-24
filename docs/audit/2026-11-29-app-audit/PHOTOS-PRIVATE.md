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
| `oot_flyer_square_01–15_r…png`, `oot_flyer_story_01–15_r…png`, `flyer_disco_square_r463.png` | the same members painted into the band's poster art (logo, tagline, an empty panel for the gig) | the original app's flyer templates |
| `oot-art/flyer-05-story.jpg`, `oot-art/flyer-05-square.jpg` | the same, Flyer 05 | the band flyer editor: "Out of Time poster art" (Photo), Out of Time's band only |

Each of the 75 (42 pictures, 33 pieces of poster art) was checked by eye. All show the band's real members (stylised,
but recognisable likenesses). Copies were also in 45 audit screenshots (`docs/audit/2026-11-29-app-audit/samples/
{homelayout,homelogo,homereminders,migration,upgrade,flyer-looks,ootart}`) and the staging app icon
(`staging/icon-staging*.png`, the band in front of a STAGING banner).

**Checked and left as they are (not real people):** `contacts-portrait.webp` (a generic cartoon trio), the GigLine brand
art in `brand/`, the test pictures in `workspace-proof/browser/fixtures/media/`, the tutorial posters and cast (fictional
bands). `logo.jpg` is the band's logo (no people).

The poster art was moved in a second step (Dec 24, "make the pictures private"); see §7.

## 2. Where the pictures live now

- **In the band, privately:** `bands/{b}/media/{id}` + `bands/{b}/mediaData/{id}__…`, the same store the app already uses
  for a band's photos, logo and portraits (`js/oot-media.js`). The database rules let only the band's **active members**
  read them: not another band, not a removed member, not anyone signed out (rules R15.3, R15.3b). Each stored part is
  under 1 MB (the tool checks). Cost: free (Firestore on Spark; 75 pictures, about 150 small documents, read only when used).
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
- The band pictures the tool adds (20 Home photos, 15 group pictures, the band chat picture) show up in **Home ⋮ → Change band photo → Choose from band images** (Band photo · From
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
  BIP1–BIP4): 74 added (the band already had Home photo 9), poster art as kind `poster` at full size, each part under 1 MB, 1 portrait linked (a musician with their own photo kept it), rerun empty,
  rollback leaves the band byte-for-byte as before.

The switch-over tools (`live-copy.mjs`, `rehearse-offline.mjs`, `migrate-r968.mjs migrate`) now read Home photo 9 and the
portraits from the same private folder (`--images-dir`), never from the repository.

## 5. The bandleader's steps (on the PC)

**Once, after pulling this change** (the pull removes the 75 files from the PC's copy of the repository; Git history
still has them, and this copies them from there into the private folder, outside the repository):
1. `git pull` as usual.
2. From the repository folder:
   ```powershell
   node workspace-proof\migration\band-images.mjs copy-out --from-commit 241957f
   ```
   **Success:** `Copied 75 of 75 pictures to C:\Users\…\oot-private\band-images`. Nothing is uploaded anywhere.

**At the next publish (needs his yes), in this order:**
1. **Rules:** nothing to deploy. The live rules already keep `media` and `mediaData` to the band's active members.
2. **Publish** as usual (PUBLISH.md). The published copy no longer has the 75 files (only tracked files are published,
   and `publish-live.mjs` now refuses a copy that carries one of them). From then on the live address answers 404 for them.
3. **Put the pictures back in the live band, privately** (right after the publish, with his yes). This gives the band
   back Flyer 05 under a flyer's Photo, and the old Home photos and group pictures under Home ⋮ → Change band photo →
   Choose from band images. It runs on his PC, with his own keys, like the switch-over copy (SWITCHOVER.md). It **only
   adds** pictures the band doesn't have yet. It never changes or deletes anything in the band, and never touches a
   profile, the Home photo, the logo or a flyer. Claude never runs it against the live project.
   1. **Keys** (the same kind as switch-over day): the read-only key `~\oot-private\oot-r968-reader.json` (Cloud Datastore
      Viewer) for the dry run. For the copy, a new write key: Google Cloud console → IAM → Service accounts → new account
      with only **Cloud Datastore User** → Keys → JSON → save as `~\oot-private\oot-live-copy.json`.
   2. **Optional backup first:** `node workspace-proof\migration\band-backup.mjs backup --project outoftimeband-27c19 --band <band id> --out "$HOME\oot-private\backup-before-pictures.json"` (read-only key).
   3. **Dry run** (read-only key; writes nothing):
      ```powershell
      $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-r968-reader.json"
      node workspace-proof\migration\band-images-live.mjs --project outoftimeband-27c19 --band <band id> --out "$HOME\oot-private\band-images-live"
      ```
      Check that it says `LIVE PROJECT outoftimeband-27c19 · band <band id> (Out of Time)`, then
      `Pictures to add: … (74 in all)` (fewer if some are already there), and a `PLAN FINGERPRINT`.
      The band ID is the same one as in `production\oot-band.json`.
   4. **Copy** (write key), with the fingerprint from step 3 and the project and band typed out:
      ```powershell
      $env:GOOGLE_APPLICATION_CREDENTIALS = "$HOME\oot-private\oot-live-copy.json"
      node workspace-proof\migration\band-images-live.mjs --project outoftimeband-27c19 --band <band id> --out "$HOME\oot-private\band-images-live" --apply --plan <fingerprint> --confirm "outoftimeband-27c19/<band id>" --undo "$HOME\oot-private\band-images-live\undo.json"
      ```
      Success: `APPLIED: 74 pictures added.` If it says the band changed since the dry run, run step 3 again. Running it
      twice is safe: the second time it says `Nothing to add.`
   5. **Check on his phone:** a gig's Flyer → Photo shows "Out of Time poster art" with Flyer 05; Home ⋮ → Change band
      photo → Choose from band images lists the old pictures. A bandmate's phone shows the same. Someone outside the band
      can't read any of it.
   6. **Delete the write key:** `Remove-Item "$HOME\oot-private\oot-live-copy.json"; Remove-Item Env:GOOGLE_APPLICATION_CREDENTIALS`,
      and delete the service account in the console.
   - **To undo it:** `node workspace-proof\migration\band-images-live.mjs rollback --project outoftimeband-27c19 --band <band id> --undo "$HOME\oot-private\band-images-live\undo.json" --out "$HOME\oot-private\band-images-live"`
     lists what it would remove and writes nothing. To remove them, use a write key and add
     `--apply --confirm "outoftimeband-27c19/<band id>"`. It removes only the pictures that run added. It keeps any the
     band uses by then (the Home photo, a profile photo, a flyer's photo, or Flyer 05 on a saved flyer), and says which.
   - Proven on the local emulator with a fictional band and stand-in pictures
     (`workspace-proof/test/band-images-live.emulator.test.mjs` BIL1–BIL3). Never run against production by Claude.
   - Without this step, the publish still works: the band keeps its own Home photo, logo and portraits (already private).
     It only lacks Flyer 05 and the old pictures in the chooser until the step runs.
4. On a phone: the band's Home photo, Mates portraits and Chat still show; `…/band_image_10.png` at the live address is 404.

## 6. What this does NOT do (his decisions)

- **Git history:** the 75 files remain in this public repository's history (and in forks or clones made before). Removing
  them needs a history rewrite (for example `git filter-repo`), a force-push, and asking GitHub to purge cached views;
  that was not approved ("level 1").
- **Making the repository private:** CODE-PRIVATE (a private development repository with a public site-only repository)
  hides everything in history at once, free on GitHub. His call.
- **Until the next publish** the live site still serves the files at their old addresses.

## 7. The band's poster art (second step, Dec 24)

The bandleader's "make the pictures private" covers the flyer art too. Done the same way:
- **Stored** as the band's private poster art: `bands/{b}/media`, kind `poster` (original only, its full size), ids
  `r968-poster-05-story|square` (Flyer 05) and `r968-flyer-square|story-01…15`, `r968-flyer-disco-square`. The same tool
  copies them in (its dry run lists "N poster art"). Kind `poster` keeps them out of the photo choosers (Home photo, a
  flyer's band photos), so those lists look as before.
- **The flyer editor:** Out of Time's band is offered Flyer 05 under Photo → "Out of Time poster art", as before, but the
  thumbnail and the art drawn on the flyer come from the band's private copy, and only once the band has it. Every other
  band's lists are unchanged (they never had the art). Someone outside the band can't read it (rules R15.3: active
  members only).
- **The 30 original templates and the disco square** were never offered in a band (only in the original no-sign-in
  flyer editor, which is no longer served). They are kept privately in the band, and the templates in
  `js/flyer-template-manifest.js` are retired (no artwork, not offered). Offering them in the band flyer editor as more
  poster art is possible later (each needs its panel measured, as Flyer 05 has): a proposal for the bandleader.
- 15 flyer screenshots that showed the art are replaced by the "Picture removed" card.
- Live: Flyer 05 shows for the band after the publish only once the poster art is in the live band (§5 step 3). Until
  then the band's flyer editor offers its photo-based looks, as every band has.
