# Who can do what in a private band (roles review)

- **Scope:** private-band mode on `claude/peaceful-maxwell-hw7kjr`, after the rehearsal scheduling change. Out of Time's current app (r968, legacy mode) is unchanged and not covered here.
- **Database rules:** `workspace-proof/firestore.rules`. The rules are the real protection; the app only hides buttons.
- **Roles:** owner, admin, member, guest. These come from `bands/{b}/memberships/{uid}`. Removed members can do nothing.
- **Evidence:** emulator rules tests R1–R11 and the browser tests. Rows marked *(code)* were read in the code but not tested.
- **Status:** the provisional choices behind DEC-1 to DEC-12 in [CHECKLIST.md](CHECKLIST.md) are still open for review.

**Legend**

| Mark | Meaning |
|---|---|
| ✅ | allowed |
| ⛔ | refused by the database |
| own | only their own records |
| creator | the person who created the record |

## What each role can do today

| Area | Owner | Admin | Member | Guest | UI vs rules |
|---|---|---|---|---|---|
| **Create a band** | any signed-in account becomes the owner of a new band | — | — | — | **Match** (R14.1, OB1). Rules accept the band only together with the creator's own owner membership. |
| **Invite a musician** | create, copy/share, cancel links | same as owner | ⛔ (told to ask the owner) | ⛔ | **Match** (R14.2, OB1, OB3). |
| **Join with an invitation** | — | — | anyone signed in with an active, unexpired link becomes a member | — | **Match.** Canceled/expired links are refused by the rules, and the membership id is the account (one per person). |
| **Which bands am I in?** | own memberships only | same | same | same | Collection-group query limited by the rules to your own (R14.3). |
| Band name / profile | edit | read; changes only the "Let everyone edit setlists" switch | read | read | No band settings screen yet; the setlist switch is a row in Mates ⋮ → Band options (SME.4). |
| Roles and membership | change others' role or status (never "owner") | same as owner | own only | own only | No screen; invites are server-side. |
| Roster profiles (name, instrument, colour) | add, edit, remove | add, edit, remove | edit own name/instrument/colour | edit own name/instrument/colour | **UI stricter:** every roster edit says "isn't available for private bands yet" (ISO-14). |
| Role on the roster (who can vote) | change others', with the membership | same as owner | ⛔ | ⛔ | The profile's role mirrors the membership. A change must write both together (`setMemberRole`), or the rules refuse it (R12.1). No screen yet; tested from the app code. |
| Setlists | ✅ all | ✅ all | read, share, Stage setlist; **create, edit, delete own only while the band's "Let everyone edit setlists" is on** (off by default) | read | **Match (SETLIST-MEMBER-EDIT, Dec 13):** musicians and guests get no edit items, grips or editor; their menus say "Only bandleaders edit setlists." Owners and admins set the switch (Mates ⋮ → Band options, or Setlists ⋮). Rules R3, SME.1–4; browser SME1. |
| Calendar events (gigs, rehearsals) | ✅ all | ✅ all | create, edit; ⛔ delete | read | **UI looser:** Delete is offered to members on gigs (rehearsals from proposals use Cancel rehearsal, owners/admins only). |
| **Availability: own entries** | ✅ | ✅ | add, edit, remove own | ⛔ | **Match** (AB1–AB4, R13). |
| **Availability: a bandmate's entry** | correct/remove, labeled "on behalf", recorded | same as owner | ⛔ | ⛔ | **Match.** The editor is read-only for members, and a demoted admin's open editor locks (AB3, R13.3). |
| **Whole-band blackout** | ✅ | ✅ | ⛔ | ⛔ | **Match** (AB2, R13.2). |
| Gig details, agendas, debriefs | ✅ all | ✅ all | edit; ⛔ delete | read | Same as events *(code)*. |
| Song library | ✅ all | ✅ all | add, edit; ⛔ delete | read | **UI looser:** "Delete from library" is shown to members *(code)*. |
| Personal song notes | own | own | own | own | Private by design. Owners and admins cannot read them (rules R3). |
| Pay | ✅ all | ✅ all | read, add; ⛔ edit/delete | ⛔ | No edit/delete screen for anyone (PAY-1).<br>The Pay tab is still shown to guests; their reads are refused *(code)*. |
| Contacts | ✅ all | ✅ all | read, add, edit; ⛔ delete | ⛔ | **UI looser:** Delete contact is shown to members *(code)*. |
| Band chat | read, post, delete own | read, post, delete own | read, post, delete own | read, post, delete own | No moderation: nobody can remove someone else's message. Whether guests get chat is DEC-6. |
| Direct messages | the two people only | the two people only | the two people only | the two people only | Private by design. Owners and admins cannot read them (rules R8.2). |
| Reactions | any | any | any | any | Not checked per person (ISO-15). |
| **Rehearsal proposals** | propose, vote, edit/cancel/confirm **any**, remind | same as owner | propose, vote; edit/cancel/confirm/remind **own** | ⛔ cannot see, never counted or reminded | **Match.** Tested in RS2 and RS8: a member's Edit/Cancel are hidden, direct writes are refused, and voting follows the current role. |
| **Confirmed rehearsal: Cancel rehearsal** | ✅ | ✅ | ⛔ (not even their own proposal) | ⛔ | **Match.** Only owners/admins see the action; members see neither Cancel nor Delete (RS6). The proposer's right is DEC-11. |
| Cancellation notices | read all; written by the cancel | same as owner | read own; mark seen | read own; mark seen | Written once per bandmate inside the cancel; a second cancel can't add more (R12.3). |
| Reminder outbox | read all | read all | read ones sent to or by them | ⛔ | Each reminder is written once and never changed. |
| Band activity log | read | read | read | ⛔ | Entries are written by the person who acted and are never edited (R10.6). |
| **Band photo (Home) and logo** | add/replace (Home ⋮ → **Change logo** / **Change band photo**; a new band's empty Home: **Add your logo** / **Add a band photo**; Mates ⋮ → Band photo / Band logo) | same as owner | ⛔ (Home shows a note; no menu items) | ⛔ | **Match** (BF1, BF2, R15.1, R15.4). Images can't be deleted by anyone yet (BRD-3). |
| **My portrait** | own | own | own (Mates ⋮ → My portrait) | ⛔ | **Match** (BF2, R15.1, R15.5). Shown to the whole band on Mates and Chat. |
| **Band images (read)** | ✅ | ✅ | ✅ | ✅ | Private to the band; other bands, removed members and signed-out visitors are refused (R15.3). |
| **Flyers** | make, save (approve), send to band chat | same as owner | same as owner | ⛔ save; can view | Members' saves count as approval (BRD-7, decision). Delete: owners/admins in the rules, no screen. |
| **Venue memory** | add, edit; delete in rules | same as owner | add, edit | ⛔ | Public details only; the rules refuse extra fields such as a booking contact (R15.4). No venue list screen (BRD-6). |
| Booking contact (gig) | edit | edit | edit | read | Labelled **Booking contact (private)** in private bands; never on flyers or venue records (BF1, BF-U1). Guests can read gig details today. |
| **Change time, place or contact; Cancel gig** (with notices) | ✅ | ✅ | ⛔ (can still edit gig details directly, without notices) | ⛔ | **Match** (GC1, GC2, R16.1). One write: gig + change + one notice per chosen recipient. |
| **Gig notices** | read all for the gig; follow up while unacknowledged | same as owner | read own; mark opened and Got it once each | same as member (if chosen) | **Match** (R16.2, R16.3). Other members can't see who else was told. |
| **Roles** (Mates ⋮ → Roles) | set admin/member/guest | same as owner | ⛔ | ⛔ | **Match** (MB2). Never "owner" (rules). |
| Usage counters (r968 "activity") | read all, write own | read all, write own | write own | write own | Not displayed in private bands. r968 retired the counter view. |
| Announcements, important dates, availability, song suggestions, notification settings/log, push | — | — | — | — | **Still Out of Time's shared data** in private bands (ISO-8, ISO-9, ISO-10, ISO-13). |

## How the app decides "admin" today

- **Rehearsals and availability** use the band role. For availability it is read live from the roster, which mirrors the membership, so a demotion takes effect in an open editor.
- **Everywhere else**, `isMeAdmin()` / `_isAdmin()` still read the r968 `admin` flag on Out of Time's member records.
  - Private-band roster profiles have no such flag, so these checks are false for everyone.
  - Admin-only r968 screens (Member Activity, Notification Log, notification policy, blackouts for another member) never appear in a private band.
- **Not done in this change:** switching the global admin check to the band role.
  - Those screens still read Out of Time's shared announcements, suggestions and notification log.
  - A band owner would gain delete rights over Out of Time's data.
  - Do it together with moving those areas into the band (ISO-8 to ISO-10).

## Where an admin override would help

| Area | Today | Suggested override |
|---|---|---|
| Rehearsal proposals | Owners/admins edit, cancel, confirm and remind on any open proposal. | **Done in this change.** |
| Confirmed rehearsal on Calendar | **Done:** owners/admins have **Cancel rehearsal** with details, notices and history. The member who proposed it can't cancel it. | Decide whether the proposer may (DEC-11). |
| Availability for another member | **Done:** owners/admins correct or remove a bandmate's entry with an explicit label; it is recorded on the entry and in Band Activity. | Decide whether they should (DEC-15). |
| Band chat | Nobody can remove another person's message. | Owner/admin hide or delete for moderation. |
| Pay | Rules allow owner/admin edit/delete, but there is no screen. | Add edit/delete for owners/admins (PAY-1). |
| Roster | Rules allow owner/admin edits, but the app has no editor. | Roster editor for owners/admins (ISO-14). |
| Setlists, songs, contacts, events | Rules already restrict delete to owners/admins (setlists: also the creator). | Hide the Delete buttons from people who can't use them, so they don't hit an error. |

## Privacy that must stay as it is

- **Direct messages:** only the two participants. No owner/admin access (rules R8.2).
- **Personal song notes:** only the member (rules R3).
- **Reminders:** only the recipient, the sender and owners/admins can read them. Other members can't see who was nudged.
- **Cancellation notices:** only the recipient and owners/admins.
