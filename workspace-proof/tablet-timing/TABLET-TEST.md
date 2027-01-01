# Tablet timing test

Times the live app (4412c09b) against the "faster tabs" version (99d0d4f5) on the real tablet, over the USB cable. The band
is made up (Harbor Street Band). The pages come from this PC and can't contact the live app, its data or its alerts.

## For the person: what to do by hand

If some of these are done already (developer switches on, cable in), check them with the person and skip ahead.

On the tablet:
1. Open Settings, then About tablet, then Software information.
2. Tap Build number seven times. Type your tablet's PIN if it asks.
3. Go back to Settings. Open Developer options at the bottom.
4. Turn on USB debugging. Tap OK.
5. Plug the tablet into the PC.
6. If it asks what to use USB for, any choice is fine.
7. When it asks "Allow USB debugging?", tap Allow. Ticking "Always allow from this computer" is fine: it is undone at the end.
8. Open Chrome once. If it shows a welcome page, go past it. Close its other tabs if you can.
9. Leave the tablet unlocked, lying flat, out of its case and out of the sun.
10. Don't touch it until the PC says Finished. It taps and turns by itself. The test keeps its screen on.

Keep the PC plugged in and awake. To stop at any time, press Stop the test at http://localhost:8790 on the PC, or ask Claude.

When it is over, on the tablet:
1. Open Settings, then Developer options.
2. Tap Revoke USB debugging authorizations. Tap OK.
3. Turn off USB debugging.
4. Turn off the switch at the top of Developer options.
5. Unplug the cable.

## For the Claude session on the PC (PowerShell)

Rules: use only the made-up band this test brings. Don't open, read or change the real app, Firebase or the person's other
Chrome tabs. Never ask for a password, PIN or code. Install nothing else. Don't commit or push. Ask before downloading (step 1).

1. Say what will be downloaded, and get a yes: Node (38 MB, nodejs.org), Google's platform-tools (about 7 MB, Google's Android
   SDK terms apply) and the two versions of the app (about 25 MB). All of it goes in `C:\oot-tablet`; nothing is installed in
   Windows. Git is needed: `git --version` (if missing, `winget install Git.Git`, about 70 MB, with their yes).
2. Get the test (the branch `tablet-timing`):
   ```powershell
   git clone --depth 1 --no-checkout --filter=blob:none --branch tablet-timing https://github.com/richescarcega-crypto/outoftimeband C:\oot-tablet\app
   cd C:\oot-tablet\app
   git fetch --depth 1 --filter=blob:none origin 4412c09b89fe4e5b47efcec0236c2d5a695ecba4 99d0d4f5a259ce22e0a1e2184fc29caec0075518
   git sparse-checkout set --no-cone workspace-proof/tablet-timing/ workspace-proof/browser/big-band.mjs workspace-proof/browser/appfonts/
   git checkout
   cd workspace-proof\tablet-timing
   ```
3. Get the two tools, from these two addresses only:
   ```powershell
   $ProgressPreference = 'SilentlyContinue'; New-Item -ItemType Directory -Force work | Out-Null
   Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile work\pt.zip
   Invoke-WebRequest 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip' -OutFile work\node.zip
   (Get-FileHash work\node.zip).Hash -eq '97CDE0E6F2BFC44422CDB37EA507CA06F257B8BD70852EE532D44684E46561FC'   # must say True
   Expand-Archive work\pt.zip work -Force; Expand-Archive work\node.zip work -Force
   ```
4. `.\test setup` gets both versions ready.
5. Ask the person to do their list above. Then `.\test check` until it says Ready. It says in plain words what is wrong.
   Tablet never found, cable good: Windows may need Samsung's own USB driver (developer.samsung.com, about 35 MB; ask first).
6. Try it: `.\test run --quick`, in the background. Held sideways only, once round: about 15 to 20 minutes.
   Open http://localhost:8790 for the person: it shows what is happening, the time left, and Stop.
7. If that ended well: `.\test run` (sideways and upright, three rounds: about an hour and a half to two hours, most of it
   waiting for live). Each finished part is kept, so stopping early still gives numbers. At 40 °C it pauses until the tablet cools.
8. Stop early: `.\test stop`. After a crash or a pulled cable, always: `.\test clean` (puts back turning and sleep).
9. Give the person the short summary it prints, as it is. `.\test table` has every tab. Both come from one file,
   `results\results-….json`. It holds times, the tablet's model and heat; no names, no serial number.
10. Finish: `work\platform-tools\adb.exe kill-server`, ask the person to do "When it is over", and offer to delete `C:\oot-tablet`.

## What is timed, and what isn't

Counted from the finger touching the glass, by the tablet's own clock. **Seen:** the tab is on the screen, by the browser's own
time for that picture. **Usable:** drawn, then a fifth of a second with no piece of work over 50 ms. Usable is counted as on the
slowed desktop (Jan 1; same band and picture sizes), so the summary sets that number beside it
(in the summary it is never shown as earlier than seen; the results file and `table` keep the plain reading).

Each part opens the app afresh, then goes Home to each tab and back (12 taps): first time, again, and after a "Saved" note. A
second opening: first time again, turned both ways on every tab (sideways parts only), and after tonight's gig page was opened
and closed. Touches and turns are Android's own (`input`, `cmd window`).

Not measured:
- **Firebase's own work.** A stand-in answers from inside the page. The local database would need Java and about 200 MB more, and
  still isn't the live one. Checked on a computer slowed 6 times: live 9.0 s with the stand-in, 10.4 s with the local database;
  faster version 0.35 s with both. So the stand-in, if anything, flatters live.
- Opening the app, signing in, a weak signal, bandmates' changes arriving, alerts.
- The installed app's own window: the same Chrome without the address bar, so its pages are a little taller.
- The real band's size and pictures. The made-up one has 160 songs, 60 dates, 300 messages, and noise for photos.

Shortcuts a customer can't take: the band, its account and its pictures are put in the page by the test, and the "Saved" note is
shown by calling the app's own note function.

Tried so far only on a computer, with `pretend-tablet.mjs` standing in for adb and the tablet; never on a tablet.
