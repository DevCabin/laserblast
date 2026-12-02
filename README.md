# LASERBLAST

A first-person pixel-arcade shooter in a fighter cockpit. Clear a 90-second asteroid field, split big rocks into smaller hazards, and watch the aft camera when an enemy swings around behind you. Your score and best run appear after the sortie.

| Action | Phone (landscape recommended) | Keyboard |
| --- | --- | --- |
| Fly left/right/up/down | Drag anywhere on the left half | WASD or arrow keys |
| Fire the forward laser | Hold **FIRE** | Hold Space |
| Boost | Hold **BOOST** | Hold E |
| Brake-check | Hold **BRAKE** | Hold either Shift key |
| Pause or resume | Pause button, then Resume flight | P or Esc |
| Sound | Sound button | Tab to Sound, then Enter |

Boost makes you close on asteroids faster and puts some distance on a pursuing fighter. It does not replace the brake-check. When the aft warning appears, hold **BRAKE** until the fighter overshoots, then **FIRE** when it appears ahead. You can also strafe to dodge its shots. The field starts sparse and gets denser. Rocks and fragments that pass through the center of the canopy damage the hull; those that slip by the edges don’t.

Uses plain HTML, CSS, JavaScript and Canvas. No packages, asset downloads or build step. Open `index.html` or serve the folder with `python -m http.server 8901`. Import this repository into Vercel as an **Other** project with no build command; the repo root is the static site.

New to the project? [Start with DEVELOPERS.md](DEVELOPERS.md).
