# Sample flyers (fictional bands, venue and images)

These are the exported files from browser tests BF1–BF3 in `workspace-proof/browser/brand-flyer.browser.test.mjs`. They were downloaded through the editor's **Download** button.

To regenerate them:

```bash
OOT_WRITE_FLYER_SAMPLES=1 npm run test:browser
```

Run it in `workspace-proof`.

| File | What it shows |
|---|---|
| `sample-phone-ALPHA-Crew-Harbor-Lights.jpg` | **Phone sharing**, 1080×1920 JPEG. Band photo start, transparent logo, optional message, venue details from the (controlled) lookup as corrected by the bandleader. |
| `sample-print-ALPHA-Crew-Harbor-Lights.png` | **Print**, US Letter 2550×3300 PNG (300 dpi). Same flyer with its own crop. |
| `sample-phone-ALPHA-Crew-venue-artwork.jpg` | Second ALPHA gig at the same venue: **Venue artwork** start, venue details and approved artwork reused. |
| `sample-phone-BRAVO-Unit-AI-artwork.jpg` | A different band at the same venue: its own WebP AI-style artwork, venue entered by hand. |
| `check-long-venue-no-photo-phone.jpg` | A band with no photo or logo (monogram first draft) and a 100-character venue name. |
| `check-missing-image-phone.jpg` | The saved image can't be loaded: the editor warned and the flyer still renders. |

**Notes for review:**
- The test browsers block Google Fonts, so these use the Arial fallback. On phones the app draws with Russo One / Exo 2.
- The "…PHOTO" fragment at the top of ALPHA's phone sample is a label inside the fictional test photo, kept by the 1.15× crop.
