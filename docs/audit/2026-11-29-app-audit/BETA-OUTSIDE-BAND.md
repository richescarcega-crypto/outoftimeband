# Outside-band beta: what to send and what they can try (2026-12-02)

## The one link

**https://oot-staging.web.app/**

It opens on **Create an account** and then **Create my band**. Deploy the tested commit there first (see the handoff); staging was serving `21d48e8` when Rich last checked.

## Welcome message (send it to yourself, then forward it)

> Hi! I'm trying out a new app for bands — the schedule, setlists, chat and gig flyers in one place — and I'd love your band's first impressions.
>
> 1. On your phone, open **https://oot-staging.web.app/** → **Create an account** → **Create my band**.
> 2. **Mates → Invite a musician** → text the link to one bandmate.
> 3. **Calendar** → tap a date → **Gig**, then **Make flyer** → **Share flyer → Band chat**.
>
> It's a test version (orange STAGING tab). It sends no phone alerts yet, so please don't put anything private in it. Whatever confuses you is exactly what I want to hear — reply with a screenshot. Thanks! — Rich

The one-minute video, **Start your band and invite your first musician**, can go with it: `samples/beta/start-your-band-tutorial.mp4`.

## What an outside band can try now

Proven end to end in **BETA1**, on two emulated phones, with no seeded data and through the app's own screens:

1. **Create the band.** A new leader opens the link, creates an account and names the band. Home shows the tabs straight away, with empty states that say what to do.
2. **Invite a musician.** Mates → **Invite a musician** → the link.
   - The musician opens it on their phone, creates an account, joins, and sees "You joined …".
   - The leader sees them on Mates.
   - The band's name shows while it loads, never its internal id.
   - Tapping Invite right after creating the band waits for the leader's role instead of refusing.
3. **Book a gig.** Calendar → a date → **Gig** → name, venue, address, show time.
4. **The first flyer.** The gig's card → **MAKE FLYER** → **Save flyer** → **Share flyer → Band chat**. The card then reads **VIEW FLYER**.
5. **The musician sees both.**
   - The flyer arrives in band chat.
   - On the Calendar the gig shows **VIEW FLYER**, which opens the saved poster with **Share**. Musicians don't get Make, Update or Edit.

**Also there:** setlists with breaks, song links, rehearsal proposals and votes, availability, pay with "who got what", contacts, roles, the band's logo, photo and portraits, and important dates.

## Known limits to tell them

- **No phone alerts** on staging; they see changes when they open the app.
- **Chat attachments** (photos and PDFs) aren't there yet. Flyers are the exception.
- **The data is test data.** Staging may be reset; a band that likes it would be moved to the real app later.
- **iPhone:** after "Add to Home Screen", the app may ask you to sign in once more.

## What to ask them afterwards

- Where did you hesitate?
- What did you expect to find and didn't?
- Did your bandmate get in from the link without help?
- Did the flyer look like something you'd post?
