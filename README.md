# Turbo Turf Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/biesepuluh/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Submitted to the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600) and built with an AI coding agent.

An original five-a-side arcade soccer game that runs fully offline in a desktop browser. Choose one of eight national teams (Argentina, France, Brazil, Spain, England, Germany, Portugal, Netherlands), pick clear day, night floodlit, or rain that makes the ball skid and splash, set a team tactic, and play two-minute matches with dribbling, passing, through-balls into space, switch play, rainbow-flick and elastico skill moves, placed/power/chip shooting, skill dashes, tackles, fouls and free kicks behind a defensive wall, corners with selectable routines and headers, counter-pressing and touchline pressing-trap AI, angle-bisector goalkeeping with quick distribution to the free man, diving saves checked by VAR goal-line technology, instant goal replays, kickoffs after goals, a live scoreboard with possession and momentum, and full-time statistics. Play a friendly, take on the Cup Run, enter the eight-team Tournament bracket (quarter-final, semi-final, and final with simulated results in the other ties; knockout ties level at full time go to golden-goal overtime, then a penalty shootout), or go straight to a best-of-five Penalty Shootout. Every match earns season points toward unlocks — Golden Boots, the Star Ball, and the Champion Aura.

![Goalkeeper save](screenshots/01-save.png)

![Rainbow flick skill move](screenshots/02-skill.png)

## How to run

Open `game/index.html` in a desktop browser, or serve the entry the make.fun way:

```sh
node serve.ts        # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # write the hand-in dossier
```

Nothing needs building, no account or network is needed, and no external assets are loaded. The repository follows the make.fun game-kit layout:

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` into the output directory and writes `dossier.json`
- `serve.ts` — a tiny local static server for `game/`
- `vendor/makefun-game.ts` — the vendored make.fun dossier library (unmodified)
- `game/index.html` — the page shell holding the canvas
- `game/styles.css` — the responsive 16:9 layout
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
| Rainbow flick | `G` (lobs the ball over the nearest defender; run onto it) |
| Elastico | `V` or `H` (instant lateral burst past a marker) |
| Team tactic | `B` cycles High Press / Mid Block / Low Block (also on the menu) |
| Corner routine | `1` near-post · `2` far-post · `3` short, then `Space` or click to swing it in |
| Tackle | Left mouse button or `Space` while defending |
| Switch player | `Q` or `Tab` |
| Sprint | `Shift` (drains stamina) |
| Your team (menu) | Click a team, or `←`/`→` |
| Opponent (menu) | `◀`/`▶` buttons, or `↑`/`↓` |
| Weather (menu) | Click, or `W` (Clear Day / Night Floodlit / Rain) |
| Difficulty (menu) | Click, or `D` (Amateur / Pro / Legend) |
| Formation (menu) | `1` Balanced · `2` Attacking · `3` Defensive |
| Mode (menu) | `C` cycles Friendly / Cup Run / Tournament / Penalty Shootout |
| Penalty kick | Mouse aim + click (or `Space`) to shoot; move the keeper with the mouse and click to dive |
| Pause / resume | `P` or `Esc` |
| Restart | `R` |
| Sound on/off | `M` |
| Start / play again | `Enter` or the on-screen button |

Your active player carries a yellow ring with a stamina bar underneath (a rainbow aura once the Champion Aura unlock is earned, and golden boots once Golden Boots are unlocked). An orange ring marks a counter-presser hunting the ball, and a dashed touchline zone marks a live pressing trap. While your team has the ball, the dashed arrow shows the mouse aim direction, the green line previews the pass lane `E` would use, the cyan lane with the gold run arrow previews the through-ball `Shift+E` would thread into space for the runner attacking it, and the bar above the player shows shot power — it turns green at full charge, when the shot becomes a chip that lobs over defenders.

## Features

- Eight national teams with distinct kits (ARG, FRA, BRA, ESP, ENG, GER, POR, NED): pick your team and cycle the opponent on the menu; team names, codes, and colours run through the scoreboard, crests, crowd, and commentary
- Five-a-side teams with goalkeeper, defenders, midfielder, and forwards — three selectable formations (Balanced 2-1-1, Attacking 1-1-2, Defensive 2-2-1)
- Eight-team Tournament bracket: your quarter-final, semi-final, and final path through a full bracket whose other ties are simulated and shown on the full-time screen; a tie level at full time goes to 30 seconds of golden-goal overtime (next goal wins), then a penalty shootout, with a trophy for champions. The three-round Cup Run remains available as a shorter route
- Skill moves with real input: `G` rainbow flicks the ball over the nearest defender (who is left stumbling) and you run onto the landing; `V`/`H` elastico bursts sideways past a marker and beats a timed tackle. Both cost stamina, have cooldowns, and the red AI uses them in one-on-ones
- Corner kicks and set-piece tactics: a defender's last touch over the goal line wins a corner (an attacker's wins a goal kick). Pick near-post flick, far-post cross, or short corner (`1`/`2`/`3`); attackers attack the cross, defenders head clear, the keeper punches close crosses, and headers are directed at the far corner
- VAR goal-line technology: close saves and every goal raise a broadcast VAR panel measuring the ball against the line ("NO GOAL — 3cm from the line" / "GOAL CONFIRMED"), with rain splashes bursting off the keeper's gloves on wet saves
- Team tactics and pressing traps: High Press / Mid Block / Low Block shift the defensive line and squeeze the formation toward the ball; a high-press side traps a carrier near the touchline — the presser shows him outside while the cover man seals the inside lane. The AI changes tactic with the score and clock
- Career season points and unlocks: wins, draws, and goals earn points across matches (saved locally), unlocking Golden Boots (+3% team speed, gold boots), the Star Ball (golden match ball), and the Champion Aura (rainbow active-player ring)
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
- Opponent AI that presses, springs touchline traps, covers passing lanes, dribbles, beats men with rainbow flicks and elasticos, threads through-balls, switches play under pressure, chooses placed, power, or chip shots by distance and keeper position (picking the corner farther from the keeper, tucked closer to the post on Legend), attacks and clears corners, and pushes harder when trailing late
- Goalkeepers that position on the angle bisector between ball and posts, advancing off their line to narrow the angle, read shots and dive at full stretch, punch close crosses, and distribute quickly to the free man — throwing long to a free forward to launch the counter
- Ball physics with friction, goal-post bounces, motion trails, airborne chips, curved shot arcs with goalmouth target rings, and a rippling net on goals
- Two-minute matches, countdown kickoffs, goal celebrations with confetti, and alternating kickoffs
- Live scoreboard with team crests, clock bar, shots and on-target counts, possession split, momentum needle, and a commentary ticker
- Full-time statistics table: shots, on target, pass accuracy, through balls, tackles, fouls, saves, skill moves, corners, headers, possession, an MVP award, season points earned, and the tournament bracket
- Three difficulty levels — Amateur, Pro, Legend — that genuinely change AI speed, reaction time, tackle success, shot placement, keeper strength, counter-press duration, and foul aggression
- Procedural WebAudio sounds for kicks, tackles, saves, whistles, and goals — no audio files
- Deterministic screenshot scenarios for repeatable visual checks

![Corner header golden goal](screenshots/03-goal.png)

## Match flow

1. Choose your national team, the opponent, weather, difficulty, formation, tactic, and mode (Friendly, Cup Run, Tournament, or Penalty Shootout) on the start screen.
2. Click **KICK OFF** or press `Enter`.
3. Score more goals than the opponent before the two-minute clock expires. Beat men with `G`/`V`, spring or escape pressing traps with `B`, and win corners to attack crosses with headers.
4. After every goal, the conceding team restarts from kickoff. A mistimed hard tackle concedes a free kick with a wall; a defender's last touch over the line concedes a corner.
5. In the Cup Run and Tournament, a tie level at full time goes to golden-goal overtime, then penalties. In the Tournament, the other bracket ties resolve around yours.
6. At full time, review the statistics table, MVP, season points, and bracket, then play again — or advance to the next round.

## Technical notes

- Everything renders to a single HTML5 canvas at a logical 1280×720 resolution.
- The game is plain local HTML, CSS, and JavaScript: no CDN links, web fonts, images, audio files, `fetch` calls, or other network requests.
- `game.js` is organized into configuration (national teams, weather, difficulty, tactics, skills, career unlocks), utilities, audio, input, match state, formations with tactic-driven block shifting, tournament bracket and career progression, stamina, dash and skill moves (rainbow flick, elastico), through-balls and switch play, shot-type selection, counter-pressing and pressing-trap AI with angle-bisector goalkeeping and free-man distribution, fouls, free kicks, corners with routines and headers, VAR goal-line checks, golden-goal overtime, penalty shootouts, ball physics (chips, crosses, shot arcs, and keeper dives), instant goal replays, statistics and commentary, stadium rendering, scenarios, and the main loop.
- AI decisions run on a small deterministic RNG, so behavior and screenshot scenarios stay repeatable.
- A small `window.__SOCCER__` test API exposes state and scenario controls for automated verification; normal play does not need it.

## Screenshots

- `screenshots/01-save.png` — Champions Final in the rain, ARG 2–1 FRA with 8 seconds left: Argentina's keeper at full stretch, fingertips on the ball with splashes bursting off his gloves, gold shot arc and trail, the big SAVED banner, and the VAR goal-line panel ruling NO GOAL, 3cm from the line
- `screenshots/02-skill.png` — level at 2–2 in the Champions Final: ARG #9 rainbow-flicks the ball over the France defender, green skill arc and landing ring showing where he will collect it
- `screenshots/03-goal.png` — golden-goal winner from a far-post corner: #9's header, confetti, scorer ring, VAR confirming the goal, and the instant REPLAY panel tracing corner cross, header, and net
- `screenshots/04-fulltime.png` — tournament champions' full-time screen: statistics with skills, corners, and headers, MVP, season points and the Champion Aura unlock, and the full eight-team bracket (ARG 3–1 NED, 2–1 BRA, 3–2 FRA)
