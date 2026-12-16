# SF Aim Trainer — Offline-First 3D FPS Lab

An offline-first **3D FPS Aim Trainer Progressive Web Application (PWA)** built with HTML5, CSS3, JavaScript ES Modules, and a locally bundled **Three.js (`0.187.0`)** engine. Designed for Chrome and Microsoft Edge on Windows 10/11 and playable 100% offline after initial caching.

**Live App (GitHub Pages):** `https://lowkeylang.github.io/SF-Aim-Trainer-offline/`

---

## Features

- **Offline-First PWA**: Precaches all 19 app files via `service-worker.js` (`sf-aim-trainer-v1.0.7`), supports standalone desktop installation via `manifest.json`, and requires zero external CDNs or backend APIs.
- **6 Training Scenarios**:
  - **K-Jump AI Duel**: Special Force style targets performing vertical hops, mid-air crouch tucks, and rapid air-strafe reversals.
  - **CS:GO Counter-Strafe**: Counter-Strike CT & T bots performing sharp A-D counter-strafe peeks, shot-stops, and tactical crouch-peeks.
  - **Static Grid Flick**: Stationary targets across staggered range lanes.
  - **Strafe Tracking**: Continuous lateral strafing targets with directional switches.
  - **Multi-Target Rush**: Four active targets combining strafes, forward pushes, and K-Jumps.
  - **Headshot Precision**: Armored targets that take damage only on headshots.
- **Player Auto K-Jump**: Hold `Shift` while moving to chain continuous K-Jumps with increased strafe speed and mid-air crouch tuck.
- **Weapon, Recoil & Spread Lab**:
  - Built-in profiles: `M4A1 Tactical`, `AK-47 Kalash`, `K2 Special Force`, `FAMAS F1`, and `PSG-1 Marksman`, plus custom cloned profiles.
  - Tune RPM, body/headshot damage, magazine size, vertical/horizontal recoil, recoil recovery, hip/ADS spread, bloom, movement inaccuracy, and **Unlimited Ammo**.
- **Quick Range & Aim Controls**:
  - Adjust **Mouse Sensitivity**, **Enemy Near/Far Distance (m)**, **Bot HP (20–300 HP)**, **Unlimited Ammo**, FOV, and dynamic crosshair styling (`classic`, `cross`, `dot`).
- **Offline Persistence & Backup**:
  - Stores training history, personal best records, lifetime stats, weapon profiles, sensitivity configs, and custom presets in **IndexedDB** (`sf_aim_trainer_db`) and UI preferences in `localStorage`.
  - Includes JSON backup export and import (`replace` or `merge`) in the **Offline & Backup** tab.
- **Procedural Web Audio SFX**: Synthesizes rifle shots, body/headshot hit markers, armor clinks, reloads, and countdown beeps with zero external audio files.

---

## Controls

| Input | Action |
| :--- | :--- |
| **Mouse** | Aim (Pointer Lock + fallback aim) |
| **Left Click** / **F** | Fire rifle |
| **Right Click (Hold)** | Aim Down Sights (ADS) |
| **R** | Reload |
| **W A S D** | Move on firing platform |
| **Space** | Jump |
| **Shift (Hold)** | Auto K-Jump |
| **ESC** | Pause & live recoil/sensitivity/ammo menu |

---

## Running Locally (Windows)

### Option 1 — One-Click Launcher
Double-click [`run_sf_aim_trainer.bat`](run_sf_aim_trainer.bat). It starts a local static server on `http://localhost:4173` (using Python 3, `py`, or a Node.js fallback) and opens your browser automatically.

### Option 2 — Manual Command
```powershell
python -m http.server 4173 --bind 127.0.0.1
```
Then open `http://localhost:4173` in Chrome or Edge. Once the status pill shows **Offline Ready**, click **Install App** to install it as a standalone offline application.

---

## Project Structure

```text
sf_aim_train_lab/
├── index.html                  # App shell, menus, 3D HUD, pause & results modals
├── manifest.json               # Standalone PWA manifest
├── service-worker.js           # Cache-first offline Service Worker
├── run_sf_aim_trainer.bat      # Windows one-click local server launcher
├── styles/main.css             # Tactical dark UI & dynamic crosshair styles
├── icons/                      # Local PNG & SVG PWA icons
├── vendor/three/               # Locally bundled Three.js 0.187.0 ES modules
└── src/
    ├── audio/sfx.js            # Procedural Web Audio API sound effects
    ├── data/defaults.js        # Default weapons, sensitivity configs, scenarios, presets
    ├── engine/
    │   ├── rangeBuilder.js     # 3D range geometry, lighting, tracers & impacts
    │   ├── soldierTarget.js    # Articulated soldier hitboxes & K-Jump AI movement
    │   ├── weaponSystem.js     # Viewmodel, recoil, spread, ADS & player K-Jump
    │   └── gameSession.js      # Main simulation loop, spawning & telemetry
    ├── storage/
    │   ├── db.js               # IndexedDB stores & JSON backup export/import
    │   └── prefs.js            # LocalStorage UI preferences
    └── ui/app.js               # Menu tabs, editors, HUD & PWA lifecycle
```
