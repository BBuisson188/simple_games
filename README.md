# Mini Games

A tiny offline-capable mini-games web app for iPhone, iPad, and GitHub Pages.

## Features

- Touch-friendly main menu with local menu artwork.
- iPad-focused immersive gameplay that locks page scrolling while Chomp Chase, Airplane Shooter, or Starfighter Arena is active.
- Airplane Shooter uses a single landscape gameplay layout and enters full-screen play automatically.
- Mad Libs with multiple stories, saved local history, redo flow, and playful custom styling.
- Airplane Shooter with plane choices, arcade controls, scoring, stages, and crash/level-complete flows.
- Starfighter Arena with ship choices, difficulty modes, enemy waves, bosses, scoring, leaderboard, and canvas-drawn ships.
- Chomp Chase with local high score, local leaderboard, and global leaderboard sync.
- Installable web app support through `manifest.json`.
- Opt-in offline support through **Prepare offline**. The last complete package stays playable if an update is interrupted.

## File Structure

```text
.
+-- index.html
+-- styles.css
+-- app.js
+-- manifest.json
+-- service-worker.js
+-- games/
|   +-- mad-libs.js
|   +-- airplane-shooter.js
|   +-- starfighter-sinistar.js
|   +-- chomp_chase_game.js
|   +-- global-leaderboard.js
|   +-- immersive-gameplay.js
+-- assets/
|   +-- icons/
|   |   +-- app-icon.svg
|   |   +-- app-icon-180.png
|   |   +-- app-icon-192.png
|   |   +-- app-icon-512.png
|   |   +-- biplane-front.svg
|   +-- menu/
|       +-- airplane-shooter.jpg
|       +-- chomp-chase.jpg
|       +-- mad-libs.jpg
|       +-- starfighter.jpg
```

## Setup

Service workers and Firebase ES module imports do not work reliably from a plain `file://` URL. Use a local or static web server for testing.

### Windows Launcher

Double-click `launch-app.bat`.

That starts a local server and opens the app at `http://localhost:8000`.

### Manual Server

1. Open a terminal in this folder.
2. Run:

   ```bash
   python -m http.server 8000
   ```

3. Open `http://localhost:8000`.

## App Usage

- Pick a game from the main menu.
- Use each game's on-screen controls on touch devices.
- Mad Libs history and game leaderboard data are saved locally in the browser.
- To test offline mode, choose **Prepare offline** while online, wait for **Ready for offline use**, then reopen while offline. On a new release, reopen online to prepare the latest version; an interrupted update leaves the last complete version available offline.

## Leaderboards

Airplane Shooter, Starfighter Arena, and Chomp Chase show one leaderboard. Firebase is the source of truth; localStorage is only used to cache the last known leaderboard and hold pending offline scores. When Firebase is reachable, each game reads a global Firestore top 10 ordered by score descending with `createdAt` as the tie-breaker where Firestore indexing allows it. Named scores are saved locally first, queued in localStorage, then uploaded with `addDoc` only if they still qualify for that game's global top 10 at sync time.

Browser Firestore access is intentionally limited to reading global scores and creating new score documents. The client does not use Firebase Authentication and never updates or deletes Firestore documents.

Each Firestore score document contains exactly `playerName`, `score`, `gameId`, and `createdAt`.

| Game | gameId | Firestore path | Local fallback key | Pending sync key |
| --- | --- | --- | --- | --- |
| Airplane Shooter | `airplane-shooter` | `leaderboards/airplane-shooter/scores` | `miniGames.airplaneShooterLeaderboard` | `miniGames.airplaneShooterPendingGlobalScores` |
| Starfighter Arena | `starfighter-arena` | `leaderboards/starfighter-arena/scores` | `miniGames.starfighterArenaLeaderboard`, `.difficulty2`, `.difficulty3` | `miniGames.starfighterArenaPendingGlobalScores` |
| Chomp Chase | `chomp-chase` | `leaderboards/chomp-chase/scores` | `chomp-chase-leaderboard` | `chomp-chase-pending-global-scores` |
| Starfighter 3D | `starfighter-3d-rookie`, `starfighter-3d-standard`, `starfighter-3d-ace` | `leaderboards/{gameId}/scores` | `miniGames.starfighter3D.{difficulty}.local` | `miniGames.starfighter3D.{difficulty}.pending` |
| Pine Ridge Run | `pine-ridge-run-summit`, `pine-ridge-run-timber`, `pine-ridge-run-blue` | `leaderboards/{gameId}/scores` | `miniGames.pineRidge.{trail}.recent` | `miniGames.pineRidge.{trail}.pending` |

Each pending sync key also has a `.globalCache` companion key that stores the last known Firestore top 10 for offline display. Additional local keys: Starfighter saves the last player name at `miniGames.starfighterArenaLastName`; Chomp Chase saves its high score and last player name at `chomp-chase-high-score` and `chomp-chase-player-name`.

Starfighter 3D ranks Campaign runs, which always start at Stage 1. Practice can start at any of the four stages and never posts scores. A named score can be saved after a loss or after clearing any stage. Saving ends the run and returns to the arcade; retrying discards that attempt, restores the stage-entry total and keeps the run eligible to save its next result. Zero-point results can be saved locally, but aren't posted to the global board. Each clear earns 1,500 points plus a speed bonus (1,200 minus 5 per active second, floored at zero). Personal fighter kills earn 100 points (up to eight in the trench); turrets earn 75. Hits cost 150 each, and laser volleys cost 1 each up to 100 per stage. Stage subtotals never go below zero. Each difficulty has its own global top 10.

The campaign runs through Asteroid Belt, Fleet Battle, Hoth, and the Death Star Trench in that order. On Hoth, disable four walkers with torpedoes: attack the chin from the front, the vent from its left, the power cell from behind, and the reactor hatch from above. Each walker earns 250 points; its two independently targetable cannons are optional. Hoth uses local procedural terrain and walker geometry, so it is part of the standard offline download.

Starfighter 3D synthesizes its sound effects locally with Web Audio. Launch or Resume activates browser audio; Sound On/Off is available in both the briefing and the flight HUD and remembers the setting on that browser.

The `beau-games` Firestore leaderboard rules allow the three exact Starfighter 3D game IDs with the same read/create access and document validation used for Starfighter Arena. Keep updates/deletes disabled; there is no need for a wildcard or to create empty collections manually.

## GitHub Pages Deployment

1. In GitHub, open the repository settings.
2. Go to **Pages**.
3. Set the source to deploy from the main branch root.
4. Save and wait for GitHub to publish the site.

This project uses relative paths like `./app.js`, which keeps it compatible with GitHub Pages project URLs.

## Home Screen Install On iPhone Or iPad

1. Open the GitHub Pages URL in Safari.
2. Tap the Share button.
3. Tap **Add to Home Screen**.
4. Keep the name or rename it.
5. Tap **Add**.
6. Launch it from the Home Screen icon.

## Development Notes

- Add or change menu buttons in `app.js`.
- Add or change Mad Libs stories in `games/mad-libs.js`.
- Change Airplane Shooter behavior in `games/airplane-shooter.js`.
- Change Starfighter Arena behavior in `games/starfighter-sinistar.js`.
- Change Chomp Chase behavior in `games/chomp_chase_game.js`.
- Change shared Firestore leaderboard behavior in `games/global-leaderboard.js`.
- Run the Starfighter 3D scoring and trench wave tests with `node --test tests/starfighter-3d.test.mjs` (Node.js 24).
- Change layout, colors, and responsive styling in `styles.css`.
- Add new local images, sounds, or other files inside `assets/`, then add those paths to `service-worker.js`.
- When cached files change, update `APP_VERSION` in `app.js` and `VERSION` in `service-worker.js`. Put the output of `node tools/offline-manifest.mjs` in `offline-manifest.json` after finalizing the assets, then run `node tools/offline-manifest.mjs --check`. The worker reuses unchanged files and only marks the new package ready after verifying its files against this inventory.
- Firebase SDK imports are mapped in `index.html` with an import map. Avoid adding other CDN scripts, web fonts, remote images, remote sounds, or analytics unless an offline plan is added.
