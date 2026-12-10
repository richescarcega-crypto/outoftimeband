# Publish the latest update (run on the bandleader's PC)

A Claude session started on the PC in the repo folder, asked "Publish the latest update", does exactly this:

1. `git pull` on the development branch (no other changes in the folder).
2. `node production/publish-live.mjs --dry-run` and report what it printed.
3. If it passed, `node production/publish-live.mjs` and report the PUBLISHED line.
4. If anything looks wrong on the phones: `node production/publish-live.mjs --rollback`.

The script refuses (and changes nothing) unless every GitHub check on the commit is green, the database rules are
unchanged since the live version, and the built copy holds no private file or secret. It never signs in to Firebase
and never changes rules or band data. Database rules go live only by the bandleader, with their explicit approval.
