# Third-party code shipped with the app

Every library the app serves from its own address, its version, where it came from and its licence. Add a row here
in the same change that adds a library.

| File | Library | Version | From | Licence | Used for |
|---|---|---|---|---|---|
| `js/vendor/qrcode-generator.js` | qrcode-generator (Kazuhiko Arase) | 2.0.4 | npm `qrcode-generator`, `dist/qrcode.js` | MIT (header in the file) | The flyer's ticket QR code |
| `js/vendor/pdfjs/pdf.min.mjs`, `js/vendor/pdfjs/pdf.worker.min.mjs` | PDF.js (Mozilla Foundation) | 4.10.38 | npm `pdfjs-dist@4.10.38`, `legacy/build/` (unchanged) | Apache License 2.0 (`js/vendor/pdfjs/LICENSE`, and the notice at the top of each file) | Songs ⋮ → Import lyrics files: reading the words out of a PDF. Loaded only when a PDF is chosen, never at start-up |

SHA-256 of the PDF.js files as shipped:
- `pdf.min.mjs` 44ec6f011027ee77791386b66c14876a5fc29e20bf0433c07c6726fff7212b72
- `pdf.worker.min.mjs` bd88805178a26c729db8c0107a5b630cb900ec070f4d8c7529a3e45530afd41d

Word (.docx) and RTF files are read by the app's own code (js/oot-lyrics-files.js) with the browser's built-in
unzip (DecompressionStream), so no library is needed for them.

Fonts and voices are listed where they are used: the stage voice (Kokoro-82M, Apache 2.0) in
docs/audit/2026-11-29-app-audit/STAGE-LYRICS.md.
