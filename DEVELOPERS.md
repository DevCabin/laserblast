# LASERBLAST: Developer Guide

LASERBLAST is a mobile-first cockpit shooter spun out of [Interceptor](https://github.com/DevCabin/interceptor). It keeps the earlier game’s fixed-step loop, pixel buffer plus crisp HUD, synthesized sound, split-thumb controls and separate rear view. The road renderer, lane behavior and car assets do not carry over. The original repo is unchanged.

## Run the game

Open `index.html` in a browser, or open PowerShell or a shell in the repo and run:

```sh
python -m http.server 8901
```

Visit `http://localhost:8901`. On Windows, `py -m http.server 8901` also works if Python is registered as `py`. No npm install or build is needed. For a phone on the same network, use the serving computer’s local address. You can also review it on a Vercel preview once the repo is connected.

## Walk the code in play order

| When you do this… | Read this file/function | What to watch for |
| --- | --- | --- |
| Open the page | `index.html`, `style.css` | The canvas draws the world, but Launch, Fire, Boost, Brake, Pause, Music and SFX are HTML buttons. The scripts load in dependency order. |
| Press Start Mission | `src/main.js`: `start()`, `playing()` | Reset the game state and held input, close the overlay, and unlock audio on the user gesture. |
| Drag to fly and hold Fire | `src/main.js`: `stickMove()`, `frame()` | The left pointer owns the stick; the fire button tracks its own pointer IDs. Cancellation, capture loss and pause clear controls so a thumb cannot get stuck. Keyboard and touch both become the same `{x, y, fire, brake, boost}` input. |
| Shoot a rock | `src/sim.js`: `step()`, `fire()` | The simulation checks the forward ray against objects in world coordinates. The nearest eligible object takes the hit. The rock type decides how many fragments, if any, the hit creates. |
| Watch the fighter pass | `src/sim.js`: `moveFighter()`; `src/render.js`: `aft()` | At negative depth the fighter has passed you. The aft display reads the same entity, not a second simulated enemy. Brake slows the player so an active pursuer overshoots into the forward view. It then flies away from the center, giving you a short shooting window. |
| Use or collect special ammo | `src/main.js`: `specialUI()`, `frame()`; `src/sim.js`: `launchOrdnance()`, `updateOrdnance()`, `updatePickups()` | A key press or button tap queues one use. The simulation spends ammo, decides hits and deposits crates. The browser only shows counts and cues. |
| See the result | `src/main.js`: `finish()` | Out of hull loses; surviving 90 seconds clears ordinary sectors; Sectors 2 and 4 require the boss defeat before Next Sector unlocks. The next sector starts a fresh field with the usual hull, ammo and scoring rules. Best score and separate music/SFX preferences persist in this browser only. |

### Why the rock grows

The player stays facing forward and strafes in world `x` and `y`. An object’s `z` is its depth relative to the player; positive is in front. The renderer projects a point with `scale = focalLength / z` and multiplies both its offset from the player and its radius by that scale. As depth falls, it looks bigger. Moving the ship right makes the stars and targets slide left. This is a perspective trick on 2D Canvas, not a general-purpose 3D engine.

### How the planets pass by

In `src/render.js`, `flybys` gives each body a start and end distance. `planets(travel)` converts the ship’s interpolated travel to progress through that distance range. Progress drives position, scale, and fade. The ranges leave open sky between worlds; the ringed planet enters from the opposite side. This layer draws before rocks and ships and never creates a simulation entity. Try holding Boost on an empty stretch: the planet should pass sooner, but the mission timer still runs normally.

### Why input and rendering are separate

`frame()` accumulates elapsed time, but the simulation advances only at 60 fixed steps per second. The renderer interpolates previous and current positions for smoother displays. Draw calls read state; hits, points and hull loss happen only in the simulation. Gameplay must not depend on canvas size or refresh rate. The world and cockpit go into a small pixel buffer; readable labels are drawn afterward at display resolution.

### First changes to try

- Set `enemyAt` to 5 in `CFG` in `src/sim.js` and trace the fighter from windshield to aft camera. Revert the change after trying it.
- Set a large rock’s health or points in the simulation, not the drawing code. Predict which unit test should change before running it.
- Try left-thumb steering and right-thumb firing together, then lift only your firing thumb. Steering should continue. Rotate or background the tab, and make sure no old press resumes.

### Tuning asteroid variety and difficulty

Read **`ROCK_MIX` → `rock()` → `fire()` and `step()`** in `src/sim.js`. The original Outer Belt mix introduces stone, ice, then iron. Other routes choose their own mix and cadence. `rock()` copies health, points, collision damage and fragment count from `ROCKS`. Stone splits in two, ice sends three smaller shards outward, and iron breaks without fragments. Shards have their own stats and never split again. The simulation owns those rules; the mineral palettes in `src/render.js` make them recognizable without affecting hitboxes.

In `step()`, the spawn timer starts with a grace period, and new spawn gaps get shorter at 16 and 35 seconds. A rock can hit only when it crosses `CFG.canopyZ`. At that exact crossing the simulation interpolates both positions and checks an ellipse around the player, expanded by the rock radius. On a hit the rock is removed, so it cannot double-charge the same collision. This is independent of screen size; the canopy graphic is not the hitbox.

### Trace a sector change from button to spawn

1. **Title and restart:** `start()` in `src/main.js` resets the visible sector number and calls `LaserSim.create(seed)`, which defaults to Outer Belt.
2. **Next Sector:** `nextSector()` increments the number and calls `create(undefined, sector)`. The simulation selects a read-only plan using `sectorPlan()`. The title and clear-screen hint come from that same plan. The soundtrack stays on the same audio element and isn't reset.
3. **During flight:** `SECTORS` in `src/sim.js` defines the opening rock, mineral order, intervals for each stretch, and enemy wing timestamps. `step()` reads `state.plan` for spawns but still uses `rock()` and `moveFighter()` for collisions and pursuit. The field lasts 90 seconds per sector; absolute sectors 2 and 4 add a boss after the timer, not on subsequent loops. After Iron Wake, the route list cycles back to Outer Belt.

**Boss stage:** `SERPENTS` stores variant stats. At 90 seconds, `bossIntro` freezes simulation except for its intro clock (1 second of warning then .65 seconds of shake). The renderer reads the clock and honors reduced motion. `startSerpent()` then ends regular spawns and clears the field without resetting hull or ammo. `serpentPose()` lays out the visible body and its shared head hitbox. Each fireball fan takes a snapshot of the player's lane at launch, then crosses the canopy plane; the shots don't follow the player. Jade fires three horizontally; Ember alternates diagonal fans of five. `render.js` draws the charging jaws and boss health, while `main.js` routes the boss cues through the existing SFX switch.

To try a tuning change, adjust one Glacier Run saucer timestamp and run the simulation tests. The rock interval rows use an exclusive end time, so keep the last phase past 90 seconds. Don't change `ROCKS` or `SHIPS` just to tune one route, since those values affect every sector.

### Two speed controls

The speed buttons sit next to each other on the right, separate from Fire. Both use the same `bindHold()` adapter as Fire, with separate pointer sets. The keyboard equivalents are **E** and **Shift**. `step()` eases current speed toward the requested throttle; brake wins when both are held. Boost stretches star trails and speeds up depth change. Brake still triggers the overshoot; boost instead widens the gap to a pursuer. Neither changes the 90-second clock.

### Six alien ship types and a shared chase

Follow **`SHIPS` → `fighter()` → `moveFighter()`** in `src/sim.js`. Each ship carries its type, health, point value, and its own movement and pursuit state. The orange hunter's spawn timer is separate from `WINGS`, the schedule that places the mint scout, violet raider, cyan skimmer, gold wraith, and late red heavy. Once any ship crosses behind the cockpit it transitions into pursuit; tapping the brake too briefly may not give it time to overshoot. One brake hold can affect multiple pursuers, without erasing their separate states.

In `src/render.js`, the forward and aft cameras both draw the same entities with their original color and silhouette. The aft display draws distant contacts first so nearby ones sit on top. The brake warning counts active pursuers, not ships that have already broken off and are flying away.

Scouts take one hit (150 points), hunters three (350), raiders four (500), and heavies six (800). Skimmers take two (250) and wraiths three (425). Skimmer movement travels mostly vertically; wraith movement sweeps horizontally. These are forward-approach paths only. Both hand off to the same pursuit and overshoot logic as the other ships. In the Outer Belt, heavies appear at 48 and 72 seconds. Other encounters reserve their heavies for the second half as well. Try changing just the heavy's health in `SHIPS`, then update the matching test and play past 45 seconds. Neither the ship schedule nor its drawing code needs to change.

### How to redraw a ship without changing gameplay

In `src/render.js`, `world()` projects a fighter into the windshield and `aft()` sizes the same fighter in the rear window. Both call `fighter(radius, model, hit)`. An optional fourth argument, `charge`, lights the heavy’s warning lamps. Its coordinates are relative to the radius: a point at `[.9, 0]` lands nine pixels to the right of center when the radius is ten. Draw the outer hull first, then add decks, cockpit glass or wing pods. At small sizes the lamp details disappear, so the main hull must carry the identity: saucer, wedge, swept wings, cross-wings, split hull or capital ship. A hit turns the outline white in either camera.

To try a cosmetic change, adjust the skimmer's dome or one color in `fleet`. Don't change `r` in `SHIPS` just to make the drawing bigger: it affects the simulation. The renderer regression test checks all six silhouettes in both camera paths and tests their hit flash.

### Follow one pursuer from mirror to windshield

In `src/render.js`, `chooseContact()` looks at active fighters behind you and picks the closest by depth. Once it sees that fighter start brake-checking, it follows the same simulation object rather than matching its model or reading the shared overshoot sound event. The range bars use the tracked ship’s depth, not a brake timer. Crossing the near threshold changes the aft brackets to coral and displays CLOSING · BRAKE; a wider exit threshold keeps the cue from flickering. The renderer returns a one-shot alert for each contact, and the browser plays it only during flight through the existing SFX switch. A new simulation state clears tracking and warning history. The ship can briefly be between cameras. During the gap the text says PASSING; the forward mint bracket appears only once the ship has a readable position in the windshield. That bracket uses the forward projection, not the mirrored aft position. Tests cover two identical ships, a contact lost from tracking, and edge clipping. The marker does not change aim or hit detection.

In `src/sim.js`, `moveFighter()` lets the skimmer begin with a sideways slide before its dive. The heavy uses the last 0.65 seconds of its existing aft-shot countdown to set `charge`. The renderer reads that value to brighten the row of warning lamps. Braking or breaking pursuit clears the warning; it doesn't introduce another attack or change damage.

### Missiles, aft bombs, and ammo drops

1. **Input:** In `src/main.js`, M and B ignore key-repeat, while the touch buttons queue one use per tap. `frame()` passes each request to the next simulation step and clears it. Pause/resume clears queued input, not stock; starting a new mission calls `create()` and reloads both counts.
2. **Combat:** `launchOrdnance()` spends one round only if there is stock. `nearestAlien()` picks the closest forward fighter in range. The shot animates toward that sprite and can pick a replacement if the fighter disappears or passes behind. With no target, the straight shot keeps the original swept hit check. Both it and the laser call `hitTarget()` for health, points and rock breakup. The bomb stays in the rear camera briefly and can remove one nearby active pursuer, never a ship ahead.
3. **Loot:** `hitTarget()` rolls for a crate only on a fighter kill ahead. It uses a separate seeded random stream so collecting gear doesn't change the asteroid sequence. `updatePickups()` checks the ship's position at the moment the crate crosses the canopy plane and updates stock, capped at nine per type. The renderer draws the crate and pickup cue; the HTML buttons show remaining stock.

To tune the loop, start with `ARMORY` in `src/sim.js`: it controls starting stock, drop chance and missile damage. Try altering one value, then run the simulation tests and play a whole mission before changing anything else.

## Background music and sound effects

The `<audio id="soundtrack">` element in `index.html` loops the MP3. It uses `preload="none"` so reaching the title screen does not need the music download. Read `syncMusic()` in `src/main.js`: Start or Resume starts playback from a user gesture. Playback stays active in both the playing and sector-clear phases, so Next Sector replaces only the flight state, not the soundtrack. Pause or ship loss stops playback. Only a new run resets the track to zero; the audio element handles looping when it reaches the end. A playback failure doesn't block the game.

The Music button saves `laserblast-music`; the SFX button still uses `laserblast-mute` and controls the synthesized Web Audio cues separately. To replace the soundtrack, update `audio/neon-groove.mp3` or change the HTML source and the public file list in `scripts/build.cjs` together.

## How Vercel serves the game

1. Git holds the readable source and tests. `vercel.json` tells Vercel to skip package installation and run the Node staging script.
2. `scripts/build.cjs` rebuilds the generated `dist/` folder and copies only the files the browser needs, including the SVG tab icon. It doesn't transform or bundle the game. The same relative script URLs work from disk, from a preview, and from a production URL.
3. The host serves `dist/index.html` at the root. When that page loads, the browser requests the stylesheet, tab icon, and three scripts. There is no backend or deployment secret. If a script or image is added later, update the public file list and its matching test.

Try this diagnostic: run `node scripts/build.cjs`, then `python -m http.server 8901 --directory dist`. Open the Network tab and reload http://localhost:8901. The page and all referenced assets should return successfully. A blank page or 404 after a deployment usually points to the wrong project root, an output override, or a mismatched asset path. The Node tests check the declared output and keep the docs and tests out of the published directory.

## Checks

Run `node --test tests/*.test.cjs` (Node 18+). The browser entry point also exposes `window.__test` only when the URL includes `?test=1`; use `read()` for a small state snapshot. If adjusting input, verify both desktop and landscape touch in a browser, then on a physical phone before calling it device-tested.
Optional actual-browser smoke: with Playwright (or Playwright Core with a separately supplied Chromium) and the built `dist/` server running, run `node tests/browser-smoke.cjs`. Set `CHROMIUM_PATH` if using a system Chromium or `GAME_URL` if testing a different origin.

## V1 boundaries

Forward flight with bounded strafe, not free-look or six-axis flight. Six ship types, no campaign, no persistent upgrades, no network state. The aft handoff highlights one threat without changing the single brake control. Three sector encounter plans cycle while the run continues.
