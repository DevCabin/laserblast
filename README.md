# LASERBLAST

A first-person pixel-arcade shooter in a fighter cockpit. Clear a 90-second asteroid field, split big rocks into smaller hazards, and watch the aft camera when an enemy swings around behind you. Your score and best run appear after each sector. Survive and choose **Next Sector** to keep flying. Every alien that passes you gives chase and shows up in the aft camera. The alien fleet includes mint wedge scouts, orange swept-wing hunters, violet cross-wing raiders, cyan flying saucers, and gold twin-hull wraiths. The biggest threat is a red capital ship that arrives at 48 and 72 seconds, takes six hits, and scores 800 points.

| Action | Phone (landscape recommended) | Keyboard |
| --- | --- | --- |
| Fly left/right/up/down | Drag anywhere on the left half | WASD or arrow keys |
| Fire the forward laser | Hold **FIRE** | Hold Space |
| Boost | Hold **BOOST** | Hold E |
| Brake-check | Hold **BRAKE** | Hold either Shift key |
| Fire a forward missile | Tap **MISSILE** | M |
| Drop an aft bomb | Tap **BOMB** | B |
| Pause or resume | Pause button, then Resume flight | P or Esc |
| Music or sound effects | **Music** and **SFX** are separate | Tab to either toggle, then Enter |

Boost makes you close on asteroids faster and puts some distance on a pursuing fighter. It does not replace the brake-check. Amber corners mark the closest active pursuer. Hold **BRAKE** to make it overshoot, then **FIRE** when mint corners pick up that same ship in the windshield. A saucer slides sideways before it dives; if a red heavy lights up behind you, brake or strafe before it fires. The field starts sparse and gets denser. Distant worlds drift past as you fly, with stretches of open sky between them. Only rocks that cross your canopy can damage the hull, and different rocks call for different moves:

| Look for | What happens |
| --- | --- |
| Gray stone | Two hits split it into two dangerous fragments. |
| Jagged blue ice | One hit flings three tiny shards outward. |
| Rust-orange iron | Four hits, no fragments. Dodge it if you’re short on time. |

**Rear chase:** Range bars and a bracket show the closest active pursuer. A short SFX cue and coral bracket warn when it closes in. Brake, watch for PASSING, then look for the mint AHEAD · FIRE marker in the windshield.

**Soundtrack:** “NEON GROOVE.” Music begins with Start Mission and continues through sector clears. It loops at the end of the track, pauses when you pause, and starts over only when you begin a new run after losing your ship. The Music and SFX switches are saved separately in your browser.

## Sector encounters

- **01 · Outer Belt:** The original opening. Learn to split stone, watch your aft camera, and look for red heavies in the second half.
- **02 · Glacier Run:** Quick patches of breakable ice leave clouds of shards. Two pairs of saucers approach from alternating sides.
- **03 · Iron Wake:** Fewer rocks, more four-hit iron. Pick a dodge lane early and save a missile for the heavy ships late in the sector.

The three routes repeat if you keep surviving. The asteroid field runs for 90 seconds, and the music plays through sector clears. Sectors **02** and **04** don't clear until you beat their Space Serpent. At the end of the field, flight freezes for the boss warning. The cockpit shakes and the serpent enters. Aim for its head and dodge yellow-orange fireball fans when its jaws glow. Jade fires three at a time and takes 22 hits. Ember fires five on alternating diagonals, swirls faster, and takes 30 hits. Reduced-motion settings skip the shake without skipping the warning. Save missiles from the field for a head start.

## Special weapons and pickups

Each mission starts with **3 missiles and 3 bombs**. A missile automatically seeks the nearest alien ahead, even off the reticle. With no alien ahead, it flies straight. A red heavy still needs a follow-up hit. Drop a bomb when a pursuer is close behind. Each bomb can take out one pursuer; a bomb dropped into empty space can expire without hitting anything.

An alien destroyed ahead can leave a glowing ammo crate. Fly through it for **+1 missile or bomb**; a kill alone doesn’t reload you. Counts are on the buttons, and a fresh mission resets both to three.

## Play locally

Uses plain HTML, CSS, JavaScript and Canvas. Open `index.html` directly, or serve the folder with `python -m http.server 8901`. No install or build is needed to play.

## Deploy to Vercel

1. In Vercel, choose **Add New → Project**, then import [DevCabin/laserblast](https://github.com/DevCabin/laserblast).
2. Use the repository root as the **Root Directory** and **Other** as the framework preset. Leave build settings to the checked-in `vercel.json`: it skips dependency installation, runs `node scripts/build.cjs`, and deploys `dist`.
3. No environment variables, storage, database, or Vercel Functions are needed. Click **Deploy**, open the deployment URL, and start a mission. Test Start Mission, steering, Fire, Boost, and Brake in desktop and phone browsers.

To check the exact static output locally, run `node scripts/build.cjs`, then `python -m http.server 8901 --directory dist` and open http://localhost:8901. `dist/` is generated and stays out of Git. See [Vercel builds](https://vercel.com/docs/builds) and the [developer walkthrough](DEVELOPERS.md#how-vercel-serves-the-game).

New to the project? [Start with DEVELOPERS.md](DEVELOPERS.md).
