# Build Log — Turbo Turf Soccer

## Assignment

Build a complete, original soccer game for the make.fun bounty **“Make the best soccer game”**, ready to submit once the owner's public GitHub repository is available. The game had to run offline from its own static files in a desktop browser, use keyboard and mouse controls, and include a pitch, goals, two teams, a ball, and a scoreboard. No account creation, login, or submission was performed during this build.

## Design decisions

- **Format:** top-down five-a-side arcade soccer on a 1280×720 canvas.
- **Player team:** blue. The active player is marked with a yellow ring; the player can switch control with `Q`/`Tab`.
- **Core actions:** move, sprint, dribble, mouse-aim, charged shoot, pass, and tackle.
- **Match length:** two minutes, short enough for repeated play and judging.
- **Difficulty:** Easy, Normal, and Hard adjust red-team speed, reaction, tackling, shot error, and goalkeeper strength.
- **Visual language:** striped grass, high-contrast white markings, blue/red kits with numbers, player shadows and running feet, goal nets, aim arrow, shot-power bar, goal confetti, and a large readable scoreboard.
- **Audio:** all sounds are generated locally with WebAudio; no audio files or network requests.
- **Offline constraint:** only local `index.html`, `styles.css`, and `game.js` are loaded. No CDN, web font, image, or API dependency exists.

## Code structure

`game.js` is organized into named sections:

1. Configuration and field geometry
2. Utilities and deterministic RNG
3. Procedural audio engine
4. Input state
5. Match state and formations
6. Player movement and steering
7. Passing, shooting, tackling, and ball capture
8. Blue teammate support and red opponent AI
9. Ball physics, goal posts, goals, and celebrations
10. Canvas rendering for the pitch, players, ball, HUD, menus, and results
11. Deterministic screenshot scenarios and a small test API
12. Main animation loop

The red AI uses role-based behavior: the nearest outfield player presses the carrier, the next player covers the route to goal, the remaining players hold a shifting formation, and the goalkeeper tracks the ball and deflects fast shots. The red carrier dribbles toward goal, avoids nearby blue players, passes under pressure, and shoots from range. Blue teammates make support runs, contain red attacks, and move into passing lanes.

## Agent build transcript summary

1. Inspected the workspace and confirmed Node 24 and a local Chromium binary were available.
2. Created the static project structure: `index.html`, `styles.css`, `game.js`, and `screenshots/`.
3. Implemented the full match: menu, difficulty selection, countdown, kickoff, five-a-side formations, controlled player, AI teammates/opponents, goalkeepers, dribbling, passing, charged shooting, tackling, goals, alternating kickoffs, timer, pause, full-time screen, statistics, particles, and procedural audio.
4. Ran `node --check game.js` successfully.
5. Searched the shipped HTML/CSS/JS for external URLs and network APIs; none were present.
6. Built a local Chrome DevTools Protocol test harness in `/tmp` to load the game from `file://`, capture console/runtime errors, record network requests, dispatch keyboard input, verify shooting, force a goal-line crossing, expire the timer, run a scripted 35-second simulation, and capture screenshots.
7. Fixed issues found during verification:
   - Prevented AudioContext creation before a user gesture, removing autoplay console warnings.
   - Reworked the HUD so the timer no longer overlaps either score.
   - Ensured the red score number is drawn in white after the red score box is painted.
   - Kept the defending team in its own half at kickoff.
   - Clamped the ball inside the net during goal celebrations.
   - Made player numbers more readable.
8. Re-ran the full browser verification after the fixes and visually inspected all screenshots.

## Verification results

Final local verification was performed in headless Chromium against the `file://` URL.

- Page loaded with the menu state and exactly 10 players.
- Starting a match entered `playing` mode.
- Keyboard movement moved the blue forward to the right.
- A Space-key charged shot registered one blue shot.
- A loose ball crossing the right goal line changed the score to Blue 1 and entered `goal` mode.
- Dribbling the ball across the goal line also scored correctly.
- The red goalkeeper distributed the ball with a pass instead of holding possession indefinitely.
- Expiring the match timer entered `fulltime` mode.
- A scripted 35-second simulation remained physically finite for every player.
- In that simulation, the ball travelled through both halves (`x` range 43 to 1226.29), the score reached Blue 1–1 Red, and the teams produced shots, passes, and tackles:
  - Blue: 1 shot, 7 passes, 7 tackles
  - Red: 2 shots, 9 passes, 3 tackles
- Network requests during reload were only the three local files:
  - `index.html`
  - `styles.css`
  - `game.js`
- Console errors: none.
- Runtime exceptions: none.
- Screenshots are PNG files at 1280×720:
  - `screenshots/01-kickoff.png`
  - `screenshots/02-attack.png`
  - `screenshots/03-goal.png`
  - `screenshots/04-fulltime.png`

## Remaining submission steps for the owner

1. Push this local Git repository to the owner's public GitHub repository.
2. Confirm the pushed commit contains `index.html`, `styles.css`, `game.js`, `README.md`, `build-log.md`, and the four screenshots.
3. Sign in to make.fun as the owner and submit the public repository/commit link for the soccer-game bounty before the deadline.
4. Attach or reference the agent transcript/build log if the submission form asks for it separately.

## Kit-layout restructure (2026-12-08)

The first submission attempt stopped at the wallet-signing step, and the
submit-time checks named kit requirements the flat layout did not meet.
The entry was restructured to the starter-kit layout without changing
gameplay:

- `index.html`, `styles.css`, `game.js` moved unchanged into `game/`
  (relative references already pointed at sibling files).
- `vendor/makefun-game.ts` copied byte-for-byte from the kit starter;
  `serve.ts` copied from the starter for local play.
- `main.ts` written for this entry: clears the hand-in area, copies
  `game/` and `screenshots/` in a fixed order, and writes
  `dossier.json` via `buildDossier` under the bounty's scorer caps.
- `LICENSE` added (MIT with SPDX identifier), `shots.json` added
  mapping each screenshot to its deterministic demo scene
  (`?demo=1&scene=...&freeze=1`), and `.makefun/owner.json` added as
  the GitHub claim file.
- README run instructions updated for the new layout.

## Strengthening pass (2026-12-08, before round 2)

The contest counts the latest entry, so the game was deepened rather
than merely changed. Judging compares screenshots and a code outline,
so every addition is both playable and visible:

- **Stadium presentation:** crowd ends behind each goal (precomputed,
  deterministic), corner floodlight glow, ad boards, worn patches in
  front of the goals, striped kits with shorts, hair, facing wedges,
  and role tags under every player.
- **Goalkeeper dives:** keepers read incoming shots, step to the
  predicted crossing point with a fixed per-shot reading error, and
  dive at full stretch to turn fast or chipped shots away; catches
  and deflections both count as saves.
- **Chip shots:** a full-charge strike lobs the ball (height physics:
  gravity, bounce, separate ground shadow). Outfield players cannot
  gather it mid-air; keepers must dive or catch it below head height.
- **Stamina and skill dash:** sprinting drains a stamina meter with
  an exhausted state; `F` triggers a short dash burst that costs
  stamina and shrugs off tackles timed during the burst.
- **Formations:** Balanced 2-1-1, Attacking 1-1-2, and Defensive
  2-2-1 selectable in the menu (keys 1/2/3); the red AI answers with
  an attacking shape on Hard. Kickoff taker is the most advanced
  outfield player, so the striker-less shape restarts correctly.
- **Cup Run:** three knockout rounds (Easy, Normal, Hard); a win
  advances, a draw replays, a loss ends the run, and champions get a
  trophy screen.
- **Statistics and commentary:** shots on target, saves, pass
  completion and accuracy, per-player goals/shots/saves/tackles, an
  MVP award, a possession split bar with a momentum needle, and an
  event commentary ticker (goals, saves, posts, tackles, late drama).
- **AI depth:** red urgency when trailing late (earlier shots, wider
  corner aim), blue overlapping defender runs in the final third.
- **Scenarios:** screenshots regenerated from four deterministic
  scenes — keeper save, charged attack, goal celebration (confetti
  pre-stepped mid-burst, net bulge, scorer ring), and a Cup Run
  full-time panel.

Verification for this pass (headless Chromium via CDP, `file://`):
`node --check` clean; zero console errors and zero runtime
exceptions; network requests only for the three local files; a
scripted 40-second match stayed finite with both teams shooting,
saving, and passing (Red won it 2–0 against the scripted blue
inputs); a full-charge chip reached z=61 and forced a diving save;
the save scenario resolved to a registered save; dash drained
stamina 1.00 → 0.69; a Cup Run quarter-final win advanced to the
semi-final; keeper balance was tuned with 18 scripted shooting
trials so placed corner shots beat the dive while central shots are
saved. `main.ts` ran twice with byte-identical output
(dossier.json 1,071,755 bytes, under the 1,572,864-byte cap).
