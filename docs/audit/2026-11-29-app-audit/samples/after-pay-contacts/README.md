# Pay and Contacts exports after the band-scoped change

Exact files from the browser test run (`workspace-proof/browser/pay-contacts.browser.test.mjs`).

- **Band:** fictional **ALPHA Crew** (3 members: Avery Alpha, Blake Alpha, Dana Both).
- **Signed in as:** Avery Alpha.

| File | What to check |
|---|---|
| `ALPHA-Crew-PayLog.txt` | `Net: $10.05` for $100.10 − $90.05.<br>Penny split $33.34 / $33.33 / $33.33 (leftover cent to the first member listed).<br>Member totals add up to the total net.<br>Band name in the header. |
| `ALPHA-Crew-PayLog.csv` | UTF-8 BOM and CRLF.<br>One column per member plus a TOTAL row.<br>Plain 2-decimal numbers.<br>The fictional venue `=HYPERLINK(...)` is written as `'=HYPERLINK(...)` so a spreadsheet won't run it. |
| `alpha-crew-contacts.vcf` | vCard 3.0 with CRLF line endings.<br>The three members with `ORG:ALPHA Crew` and their instrument as `TITLE`.<br>The band contact with phone, email and an escaped note (`\;`, `\,`).<br>No Out of Time, other-band or shared records. |

Still needs a real device: opening the CSV in Excel, Numbers and Sheets; importing the `.vcf` into iPhone and Android Contacts (see CHECKLIST.md PH-9 to PH-11).
