# Turbo Turf Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600), built with an AI coding agent.

A complete, original five-a-side arcade soccer game that runs entirely offline in a desktop browser. You control the blue team against a red AI team in a two-minute match with dribbling, passing, charged shots, tackles, goalkeepers, kickoffs after goals, a live scoreboard, and full-time statistics.

![Kickoff](screenshots/01-kickoff.png)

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
| Shoot | Hold and release left mouse button or `Space` |
| Pass | `E` or right mouse button |
| Tackle | Left mouse button or `Space` while defending |
| Switch player | `Q` or `Tab` |
| Sprint | `Shift` |
| Pause / resume | `P` or `Esc` |
| Restart | `R` |
| Sound on/off | `M` |
| Start / play again | `Enter` or the on-screen button |

The yellow ring marks the active blue player. When blue has the ball, the dashed arrow shows the mouse aim direction and the bar above the player shows shot power.

## Features

- Five-a-side teams with goalkeeper, two defenders, midfielder, and forward
- Full pitch with goals, nets, penalty boxes, centre circle, and clear markings
- Mouse-aimed passing and charged shooting
- Tackling with success/failure states and recovery time
- Blue teammate support runs and defensive containment
- Red AI that presses, covers passing lanes, dribbles, passes under pressure, shoots, and uses a tracking goalkeeper
- Goalkeeper catches and deflections, goal-post bounces, ball friction, player separation, and dribbling
- Two-minute matches, countdown kickoffs, goal celebrations, and alternating kickoffs
- Live scoreboard, clock, shot count, difficulty indicator, and full-time statistics
- Three difficulty levels: Easy, Normal, and Hard
- Procedural WebAudio sounds for kicks, tackles, saves, whistles, and goals — no audio files
- Deterministic screenshot scenarios for repeatable visual checks

![Attacking play](screenshots/02-attack.png)

## Match flow

1. Choose a difficulty on the start screen.
2. Click **KICK OFF** or press `Enter`.
3. Score more goals than the red team before the two-minute clock expires.
4. After every goal, the conceding team restarts from kickoff.
5. At full time, review the score, shots, passes, and possession, then play again.

## Technical notes

- Rendering uses a single HTML5 canvas at a logical 1280×720 resolution.
- The game uses only local HTML, CSS, and JavaScript. There are no CDN links, web fonts, images, audio files, `fetch` calls, or other network requests.
- `game.js` is organized into configuration, utilities, audio, input, match state, AI, ball actions, physics, rendering, scenarios, and the main loop.
- AI decisions use a small deterministic RNG so behavior and screenshot scenarios are repeatable.
- A small `window.__SOCCER__` test API exposes state and scenario controls for automated verification; it is not needed for normal play.

## Screenshots

- `screenshots/01-kickoff.png` — opening kickoff formation
- `screenshots/02-attack.png` — blue attack with mouse aim and shot-power bar
- `screenshots/03-goal.png` — goal celebration and updated score
- `screenshots/04-fulltime.png` — full-time result and match statistics
