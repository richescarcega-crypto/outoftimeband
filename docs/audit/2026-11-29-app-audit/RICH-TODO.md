# Rich's to-do list (kept current by Claude)

Updated Dec 21. Two steps at a time; Claude walks you through each when you're ready.

## At your PC
1. **First backup of every band** (about 10 minutes, reads only). Steps in `production/BACKUP-ALL.md`:
   make a read-only key (Cloud Datastore Viewer), then run one PowerShell line. Tell Claude what it printed.
2. **Daily usage glance during beta** (30 seconds): Firebase console → Firestore → Usage. The free plan allows
   50,000 reads a day; tell Claude if a day goes over 25,000.

## On your phone
3. **Try "Continue with Google"** on the live app (sign out first, or use a second phone): the real Google window,
   pick your account, land in the band. Tell Claude if anything looks wrong.

## Decisions waiting on you
4. **On hold mark on the Month day card**: yes or change (picture: `shots/gig-status-month-hold.png`).
5. **Privacy page blanks** (5 answers in `PRIVACY-POLICY-DRAFT.md`): go-live date, a privacy contact address,
   how long feedback is kept, age limit (13+ with parent OK, or 18+), and which state's law applies.
   This unblocks the Terms checkbox at sign-up (TERMS-AT-SIGNUP).
6. **Google sign-in on staging** (optional): the same Firebase console steps on the staging project, so testers of
   staging can use Google too.

## Optional, 2 minutes (before inviting testers)
- **Name on the confirm-email message.** New accounts now get a "confirm your email" link from Firebase. Its subject uses the project's public name. Firebase console → Project settings → General → Public-facing name → type **GigLine** → Save. (Without it the email may show the project's id.)

## Later (not before beta)
- Domain name choice and email from our own address (after beta).
