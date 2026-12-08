# Turbo Turf Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600), built with an AI coding agent.

A complete, original five-a-side arcade soccer game that runs entirely offline in a desktop browser. Pick one of eight national teams (Argentina, France, Brazil, Spain, England, Germany, Portugal, Netherlands), choose the weather — clear day, night floodlit, or rain that makes the ball skid — and play a two-minute match with dribbling, passing, through-balls into space, switch play, charged and chipped shots, skill dashes, tackles, fouls and free kicks with a defensive wall, counter-pressing AI, angle-bisector goalkeeping, diving saves, instant goal replays, kickoffs after goals, a live scoreboard with possession and momentum, and full-time statistics. Play a friendly, take on the Cup Run (three knockout rounds against rising difficulty; ties level at full time go to golden-goal overtime, then a penalty shootout), or go straight to a best-of-five Penalty Shootout.

![Goalkeeper save](screenshots/01-save.png)

![Penalty shootout](screenshots/02-penalty.png)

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
| Through-ball | `Shift+E`, `T`, or `Shift` + right mouse button |
| Skill dash | `F` (costs stamina, beats a timed tackle) |
| Tackle | Left mouse button or `Space` while defending |
| Switch player | `Q` or `Tab` |
| Sprint | `Shift` (drains stamina) |
| Your team (menu) | Click a team, or `←`/`→` |
| Opponent (menu) | `◀`/`▶` buttons, or `↑`/`↓` |
| Weather (menu) | Click, or `W` (Clear Day / Night Floodlit / Rain) |
| Difficulty (menu) | Click, or `D` (Amateur / Pro / Legend) |
| Formation (menu) | `1` Balanced · `2` Attacking · `3` Defensive |
| Mode (menu) | `C` cycles Friendly / Cup Run / Penalty Shootout |
| Penalty kick | Mouse aim + click (or `Space`) to shoot; move the keeper with the mouse and click to dive |
| Pause / resume | `P` or `Esc` |
| Restart | `R` |
| Sound on/off | `M` |
| Start / play again | `Enter` or the on-screen button |

The yellow ring marks your active player, with a stamina bar underneath. An orange ring marks a counter-presser hunting the ball. When your team has the ball, the dashed arrow shows the mouse aim direction, the green line shows the pass lane `E` would use, the cyan lane with the gold run arrow shows the through-ball `Shift+E` would thread into space for the runner attacking it, and the bar above the player shows shot power — it turns green at full charge, when the shot becomes a chip that lobs over defenders.

## Features

- Eight national teams with distinct kits (ARG, FRA, BRA, ESP, ENG, GER, POR, NED): pick your team and cycle the opponent on the menu; team names, codes, and colours run through the scoreboard, crests, crowd, and commentary
- Five-a-side teams with goalkeeper, defenders, midfielder, and forwards — three selectable formations (Balanced 2-1-1, Attacking 1-1-2, Defensive 2-2-1)
- Cup Run tournament: quarter-final, semi-final, and final against rising AI difficulty; a tie level at full time goes to 30 seconds of golden-goal overtime (next goal wins), then a penalty shootout, with a trophy for champions
- Penalty Shootout mode: best of five kicks each, then sudden death — aim with the mouse and click to shoot (shots tucked inside the post beat even a well-read dive), then move your keeper with the mouse and click to dive against the AI's kicks; early clinches end the shootout, and a live pip scoreboard tracks every kick
- Weather and kickoff conditions: Clear Day, Night Floodlit, and Rain — rain streaks, puddles, and a slick surface that makes the ball skid further and players turn slower
- Fouls and free kicks: mistimed hard tackles (especially from behind) concede a foul; play restarts with the ball at the spot and a two-man wall that can block a direct shot
- Full stadium presentation: tiered crowd ends in team colours, floodlight pylons with lamp banks and beams, LED ad boards, checker-mowed striped grass, floodlit light pools, striped kits with role tags, and a worn centre circle
- Mouse-aimed passing with a live pass-lane indicator, charged shooting, and full-charge chip shots that lob over defenders
- Through-balls (`Shift+E`): the ball is threaded into space ahead of the best runner, who sprints diagonally in behind the defence to collect it in stride — the live cyan lane and gold run arrow preview the option before you play it
- Switch play and goalkeeper distribution that pick the open side of the pitch, for both teams
- Stamina-managed sprinting and an `F` skill dash that bursts past tackles
- Goalkeepers that read shots, dive at full stretch with a shot-arc and fingertip starburst on the save, catch chips, and distribute the ball; a full-width SAVED banner marks the moment
- Instant goal replays: every goal celebration shows a broadcast REPLAY panel with a mini-pitch shot trajectory, the scorer's name, and the trajectory drawn on the main pitch
- Tackling with success/failure states and recovery time
- Teammate support runs: diagonal through-runs, far-post runs in the final third, edge-of-box cutback spots, defensive containment, and overlapping full-back runs
- Counter-pressing: for a few seconds after losing possession (longer on higher difficulty) the two nearest players hunt the carrier while the rest squeeze up — pressers are ringed in orange
- Opponent AI that presses, covers passing lanes, dribbles, threads through-balls, switches play under pressure, picks the corner farther from the keeper (tucked closer to the post on Legend, chipping an advanced keeper), and pushes harder when trailing late
- Goalkeepers that position on the angle bisector between ball and posts, advancing off their line to narrow the angle, then read shots and dive at full stretch
- Ball physics with friction, goal-post bounces, motion trails, airborne chips, curved shot arcs with goalmouth target rings, and a rippling net on goals
- Two-minute matches, countdown kickoffs, goal celebrations with confetti, and alternating kickoffs
- Live scoreboard with team crests, clock bar, shots and on-target counts, possession split, momentum needle, and a commentary ticker
- Full-time statistics table: shots, on target, pass accuracy, through balls, tackles, fouls, saves, possession, and an MVP award
- Three difficulty levels — Amateur, Pro, Legend — that genuinely change AI speed, reaction time, tackle success, shot placement, keeper strength, counter-press duration, and foul aggression
- Procedural WebAudio sounds for kicks, tackles, saves, whistles, and goals — no audio files
- Deterministic screenshot scenarios for repeatable visual checks

![Golden goal](screenshots/03-goal.png)

## Match flow

1. Choose your national team, the opponent, weather, difficulty, formation, and mode (Friendly, Cup Run, or Penalty Shootout) on the start screen.
2. Click **KICK OFF** or press `Enter`.
3. Score more goals than the opponent before the two-minute clock expires.
4. After every goal, the conceding team restarts from kickoff. A mistimed hard tackle concedes a free kick with a wall.
5. In the Cup Run, a tie level at full time goes to golden-goal overtime, then penalties.
6. At full time, review the statistics table and MVP, then play again — or advance to the next cup round.

## Technical notes

- Rendering uses a single HTML5 canvas at a logical 1280×720 resolution.
- The game uses only local HTML, CSS, and JavaScript. There are no CDN links, web fonts, images, audio files, `fetch` calls, or other network requests.
- `game.js` is organized into configuration (national teams, weather, difficulty), utilities, audio, input, match state, formations and cup progression, stamina and skill moves, through-balls and switch play, counter-pressing AI with angle-bisector goalkeeping, fouls and free kicks, golden-goal overtime, penalty shootouts, ball physics (chips, shot arcs, and keeper dives), instant goal replays, statistics and commentary, stadium rendering, scenarios, and the main loop.
- AI decisions use a small deterministic RNG so behavior and screenshot scenarios are repeatable.
- A small `window.__SOCCER__` test API exposes state and scenario controls for automated verification; it is not needed for normal play.

## Screenshots

- `screenshots/01-save.png` — World Final, ARG 2–1 FRA with 12 seconds left: Argentina's keeper at full stretch under the floodlights, fingertips on the ball, gold shot arc and trail, and the big SAVED banner
- `screenshots/02-penalty.png` — World Final shootout in the rain: Argentina's fifth kick in the top corner, keeper diving the wrong way, pip scoreboard at 4–3
- `screenshots/03-goal.png` — golden-goal winner: celebration with confetti, scorer ring, shot trajectory, and the instant REPLAY panel
- `screenshots/04-fulltime.png` — full-time statistics table with fouls, through balls, MVP, and the champions' trophy
