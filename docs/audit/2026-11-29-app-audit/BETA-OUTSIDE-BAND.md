# Outside-band beta: the steps, in order (rewritten Dec 21)

The order matters. **The band joins the beta before its first invite.** Then every musician reads the beta terms as
they join, one screen in the join flow. If a band is added after people have joined, each of them is stopped the
next time they open the app (Join beta / Decline), and the band stays closed to anyone who hasn't joined yet
(BETA-JOIN-ORDER). The app now says this in two places:
- the bandleader's **Home ⋮ → About the beta**: "send this band code to Rich … before you invite anyone";
- Rich's **Beta dashboard → Add a band**: "N musicians already use it and see Join beta or Decline …".

## The link

**The link: https://richescarcega-crypto.github.io/outoftimeband/** (the live app; decided Dec 22, Rich: "you decide the best way"). The beta gate keeps each tester band apart from every other band. Staging (oot-staging.web.app) stays for tests: it may be reset and sends no phone alerts.

## The steps

1. **Rich sends the welcome message** (below) to the bandleader only.
2. **The bandleader** opens the link → **Create an account** → **Create my band**.
3. **The bandleader** opens **Home ⋮ → About the beta** → **Copy**, and texts the band code to Rich.
   *No invitations yet.*
4. **Rich** opens **Home ⋮ → Admin → Beta dashboard → Add a band to the beta**, pastes the code, taps **Add**.
   It says "<band> is in the beta." (and, if anyone had already joined, how many will be asked).
5. **The bandleader** sees the beta terms once, taps **Join beta**, then **Mates → Invite a musician** and texts
   each bandmate their link.
6. **Each musician** opens their link → creates an account → **Join** → reads the beta terms → **Join beta**.
   Decline is their right: they go back to their band list, and can join later from the band.

## First message: the overview (Rich, Dec 22: send the overview first, then the setup steps to those who say yes)

> Hi, this is Rich. I've been building a band management app. It helps bandleaders manage schedules, setlists,
> chat, pay, gig flyers and more.
>
> I'm looking for a few bandleaders and bands to try it out and tell me what they think. This short video tour
> shows what it can do:
> https://richescarcega-crypto.github.io/outoftimeband/tutorials/overview.mp4
>
> If you'd like to try it, let me know and I'll get you set up.
>
> And if you know other bandleaders who might find it useful, I'd really appreciate an introduction. I'll get them
> set up too.
>
> Thanks! — Rich
>
> *(Rich's own wording, Dec 22, lightly tidied.)*

The video plays straight from the link (about 44 MB, so best on wifi). Inside the app, Home's "New here? Watch the
quick overview" banner plays the same video, so the bandmates who join later see it too.

## Welcome message (send it to yourself, then forward it)

> Hi! I'm trying out a new app for bands — the schedule, setlists, chat and gig flyers in one place — and I'd love
> your band's first impressions.
>
> 1. On your phone, open **https://richescarcega-crypto.github.io/outoftimeband/** → **Create an account** → **Create my band**.
> 2. Before you invite anyone: **Home ⋮ → About the beta → Copy**, and text me the band code. I'll add your band
>    to the beta and tell you when it's done (usually within the hour).
> 3. Then **Mates → Invite a musician** → text the link to each bandmate.
> 4. Try **Calendar** → tap a date → **Gig**, then **Make flyer** → **Share flyer → Band chat**.
>
> It's a test version, so it may change or break. Whatever confuses you is exactly what I want to hear: use
> **Home ⋮ → Send feedback**, or reply with a screenshot. Thanks! — Rich

The one-minute video, **Start your band and invite your first musician**, can go with it:
`samples/beta/start-your-band-tutorial.mp4`.

## What a band can try

Proven end to end in **BETA1**, **BETAGATE** and **BD1** on emulated phones, through the app's own screens:
create the band, invite musicians, book a gig, make and share the first flyer, setlists with breaks, song links,
rehearsal proposals and votes, availability, pay with "who got what", contacts, roles, the band's logo and photos,
Send feedback, Leave band and Delete my account.

## Known limits to tell them

- **Chat attachments** (photos and PDFs) aren't there yet. Flyers are the exception.
- **iPhone:** after "Add to Home Screen", the app may ask you to sign in once more.
- **Phone alerts** depend on each phone allowing them (Home ⋮ → Notifications).

## What to ask them afterwards

- Where did you hesitate?
- What did you expect to find and didn't?
- Did your bandmates get in from the link without help?
- Did the flyer look like something you'd post?
