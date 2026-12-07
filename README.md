# Turbo Turf Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600), built with an AI coding agent.

A complete, original five-a-side arcade soccer game that runs entirely offline in a desktop browser. You control the blue team against a red AI team in a two-minute match with dribbling, passing, charged and chipped shots, skill dashes, tackles, diving goalkeepers, kickoffs after goals, a live scoreboard with possession and momentum, and full-time statistics. Play a friendly, or take on the Cup Run: three knockout rounds against rising difficulty to lift the trophy.

![Goalkeeper save](screenshots/01-save.png)

## How to run

Open `game/index.html` directly in a desktop browser, or serve the entry the make.fun way:

```sh
node serve.ts        # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # write the hand-in dossier
```

No build step, account, network connection, or external asset is required. The repository follows the make.fun game-kit layout:

- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`
- `serve.ts` — tiny local static server for `game/`
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unmodified)
- `game/index.html` — page shell and canvas
- `game/styles.css` — responsive 16:9 layout
- `game/game.js` — game state, input, AI, physics, rendering, audio, and match flow
- `screenshots/` — 1280×720 gameplay screenshots (see `shots.json` for the deterministic scenes)
- `LICENSE` — MIT

## Controls

| Action | Control |
| --- | --- |
| Move active player | `WASD` or arrow keys |
| Aim | Mouse |
| Shoot | Hold and release left mouse button or `Space` (full charge = chip shot) |
| Pass | `E` or right mouse button |
| Skill dash | `F` (costs stamina, beats a timed tackle) |
| Tackle | Left mouse button or `Space` while defending |
| Switch player | `Q` or `Tab` |
| Sprint | `Shift` (drains stamina) |
| Formation (menu) | `1` Balanced · `2` Attacking · `3` Defensive |
| Cup Run toggle (menu) | `C` |
| Pause / resume | `P` or `Esc` |
| Restart | `R` |
| Sound on/off | `M` |
| Start / play again | `Enter` or the on-screen button |

The yellow ring marks the active blue player, with a stamina bar underneath. When blue has the ball, the dashed arrow shows the mouse aim direction, the green line shows the pass lane `E` would use, and the bar above the player shows shot power — it turns green at full charge, when the shot becomes a chip that lobs over defenders.

## Features

- Five-a-side teams with goalkeeper, defenders, midfielder, and forwards — three selectable formations (Balanced 2-1-1, Attacking 1-1-2, Defensive 2-2-1)
- Cup Run tournament: quarter-final, semi-final, and final against rising AI difficulty, with draws replayed and a trophy for champions
- Full stadium presentation: crowd ends, floodlights, ad boards, striped kits with role tags, and a worn centre circle
- Mouse-aimed passing with a live pass-lane indicator, charged shooting, and full-charge chip shots that lob over defenders
- Stamina-managed sprinting and an `F` skill dash that bursts past tackles
- Goalkeepers that read shots, dive at full stretch, catch chips, and distribute the ball
- Tackling with success/failure states and recovery time
- Blue teammate support runs, defensive containment, and overlapping full-back runs
- Red AI that presses, covers passing lanes, dribbles, passes under pressure, shoots for the corners, and pushes harder when trailing late
- Ball physics with friction, goal-post bounces, motion trails, airborne chips, and a rippling net on goals
- Two-minute matches, countdown kickoffs, goal celebrations with confetti, and alternating kickoffs
- Live scoreboard with team crests, clock bar, shots and on-target counts, possession split, momentum needle, and a commentary ticker
- Full-time statistics table: shots, on target, pass accuracy, tackles, saves, possession, and an MVP award
- Three difficulty levels: Easy, Normal, and Hard
- Procedural WebAudio sounds for kicks, tackles, saves, whistles, and goals — no audio files
- Deterministic screenshot scenarios for repeatable visual checks

![Attacking play](screenshots/02-attack.png)

## Match flow

1. Choose a difficulty, formation, and mode (Friendly or Cup Run) on the start screen.
2. Click **KICK OFF** or press `Enter`.
3. Score more goals than the red team before the two-minute clock expires.
4. After every goal, the conceding team restarts from kickoff.
5. At full time, review the statistics table and MVP, then play again — or advance to the next cup round.

## Technical notes

- Rendering uses a single HTML5 canvas at a logical 1280×720 resolution.
- The game uses only local HTML, CSS, and JavaScript. There are no CDN links, web fonts, images, audio files, `fetch` calls, or other network requests.
- `game.js` is organized into configuration, utilities, audio, input, match state, formations and cup progression, stamina and skill moves, AI, ball physics (chips and keeper dives), statistics and commentary, stadium rendering, scenarios, and the main loop.
- AI decisions use a small deterministic RNG so behavior and screenshot scenarios are repeatable.
- A small `window.__SOCCER__` test API exposes state and scenario controls for automated verification; it is not needed for normal play.

## Screenshots

- `screenshots/01-save.png` — blue goalkeeper at full stretch, ball trail and SAVED banner
- `screenshots/02-attack.png` — blue attack with mouse aim, pass lane, shot-power and stamina bars
- `screenshots/03-goal.png` — goal celebration with confetti, scorer ring, and updated score
- `screenshots/04-fulltime.png` — full-time statistics table, MVP, and Cup Run progression
