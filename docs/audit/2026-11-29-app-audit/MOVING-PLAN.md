# Moving the app to its own address (draft, Dec 29, 2026)

Piece 2 of [SUBSCRIPTIONS-NEXT.md](SUBSCRIPTIONS-NEXT.md). **Nothing here is approved or started.** The address, its cost and the move
each need the bandleader's yes. The move comes before the first payment: GitHub Pages' terms don't allow a paid app.

## What a musician notices
A phone treats a new address as a new app. The band's records don't move, because they live in the database, not at the address. On each phone:

| Thing | What happens | What we do |
|---|---|---|
| Sign-in | Signed out at the new address | Same email and password; say so before they tap |
| Changes saved with no signal | Left behind if not sent yet | The old app hands over only once everything is sent |
| Phone alerts | Off until turned on again; the old ones could arrive twice | Ask once at the new address; drop the old phone record when the new one is saved |
| Home-screen icon | Still opens the old address | Show how to add the new one and remove the old one, for iPhone and Android |
| Offline copy of the app | Must load once more | Open it once on Wi-Fi before a gig |
| "Don't show again" choices kept on the phone | May show once more | Accept it; list them during the build |
| Links already sent (invitations, offers, alerts) | Point at the old address | The old address passes every link on with its whole ending |

## Recommended way
1. **Open the new address beside the old one**, same database, for a fictional band and then one volunteer. Nobody is moved.
2. **New invitations and shared links use the new address** (they're made from the address the app is open at).
3. **The old app shows one card:** "We've moved. Your band is all there." It keeps working, so nobody is stopped before a gig.
4. **After about 30 days,** the old address becomes a small page that passes links on. It never does this while changes are waiting to send.
5. **Keep that page for good.** Old texts and emails still hold those links.

Never move in the two days before a gig, and don't switch everyone in one go.

## What has to change in the build
- `manifest.json`: `start_url` and `scope` say `/outoftimeband/`.
- js/oot-app.js: the old address is written in twice (lines 1561 and 2869). Invitations, password resets and "Sent from" lines already follow
  the open address.
- The three helpers (alerts, Assistant, song lookup): each accepts named addresses only. Alerts and the Assistant take one today and need two during
  the changeover. The Assistant's live address is fixed in its code.
- production/publish-live.mjs and publish-live.yml: publish to, read "what is live" from, and roll back at the new host. Today all three use this repository's `main`.
- Firebase: the new address goes on the sign-in list. Any key limited to the old address needs the new one too.
- The offline part (js/oot-offline.js) uses the app's own folder, so it should follow. To be tested.

## Unanswered
- **Which address?** The name is the bandleader's choice; it needs a trademark look first.
- **Which host?** Firebase Hosting already runs the test site. ROADMAP lists its free limit as 360 MB a day. At about 1.25 MB of code for a
  first opening, that's under 290 new phones a day, fewer with pictures and lessons. Check the limits and commercial terms again on the day.
- **Where do lesson videos live?** They're the largest files and would use up that limit first.
- **Out of Time:** does the band move with everyone else, or later? Recommended: last, after a volunteer band has played a gig on the new address.

## Proof before anyone is moved
Two local addresses, one database, two fictional phones, starting with an ordinary sign-up at the old address:
1. An invitation made at the old address opens at the new one and joins the right band.
2. A change made with no signal at the old address arrives before the handover.
3. The same person signs in at the new address and sees the same gigs, songs and pay.
4. One gig change sends one alert, not two.
5. Going back works: the old address runs the app again and nothing is lost.

A test can't show a real iPhone or Galaxy home-screen icon or a real lock-screen alert: a person has to check those on both phones.

## Cost
Not priced. The address has a yearly fee; hosting may cost money once bands use it. Nothing is bought without a yes.
