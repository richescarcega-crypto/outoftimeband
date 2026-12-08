# Watch the overview

This is the seven-tab tour used by Help & tutorials. It uses real screens from a fictional band in the emulator, one chapter at a time. The older story-based TUT0 remains a separate regression test and does not generate the current published clip.

From the repo root, set these paths as needed and run:

```bash
export OOT_OVERVIEW_CAPTURES=/tmp/oot-overview-screens
(cd workspace-proof && ./node_modules/.bin/firebase emulators:exec --only firestore,auth --project demo-oot-workspace 'node --test browser/overview-tour.browser.test.mjs')
OOT_TUTORIAL_SPEECH_SPEED=0.94 python tools/tutorials/narrate.py tools/tutorials/overview-tour.json /path/to/kokoro-model /tmp/oot-overview-voice af_heart
python tools/tutorials/render-overview-tour.py "$OOT_OVERVIEW_CAPTURES" /tmp/oot-overview-voice/af_heart /tmp/oot-overview-built
```

Review the MP4 and English WebVTT together before copying both into `tutorials/`. Keep the setup actions in the Create and Join lessons.
