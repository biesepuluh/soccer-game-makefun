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
