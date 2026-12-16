# PROJECT_MEMORY.md — SF Aim Trainer (Offline-First PWA)

## Architecture Overview
SF Aim Trainer is an offline-first 3D FPS Progressive Web Application built with HTML5, CSS3, native JavaScript ES Modules, and a locally vendored Three.js build (`0.187.0`). No external CDNs, fonts, audio files, or backend APIs are required at runtime.

## Key Modules
- [index.html](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/index.html) — Multi-tab menu shell, 3D WebGL arena HUD, dynamic crosshair, pause recoil/sensitivity editor, results screen, and PWA install/update banners.
- [styles/main.css](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/styles/main.css) — Tactical dark UI styling using system fonts (`Segoe UI`, `Cascadia Code`/`Consolas`).
- [manifest.json](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/manifest.json) — Standalone PWA manifest for Chrome/Edge installation on Windows 10/11.
- [service-worker.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/service-worker.js) — Versioned precache (`sf-aim-trainer-v1.0.7`) of all HTML, CSS, JS, vendor Three.js modules, and PNG/SVG icons with cache-first offline serving and `SKIP_WAITING` update support.
- `vendor/three/` — Locally bundled `three.module.js` and `three.core.js` copied from `node_modules/three/build/`.
- [src/data/defaults.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/data/defaults.js) — Built-in SF rifle profiles (`M4A1`, `AK-47`, `K2`, `FAMAS`, `PSG-1`), sensitivity/crosshair configs, 6 training scenarios (`kjump_duel`, `csgo_bots`, `static_flick`, `strafe_track`, `multi_rush`, `headshot_only`), and default training presets.
- [src/storage/db.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/storage/db.js) — IndexedDB (`sf_aim_trainer_db`, v1) managing `trainingHistory`, `personalRecords`, `statistics`, `weaponProfiles`, `sensitivityConfigs`, and `trainingPresets`, plus JSON backup export and import (`replace` or `merge`).
- [src/storage/prefs.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/storage/prefs.js) — LocalStorage wrapper (`sf_aim_trainer_prefs_v1`) for lightweight UI selections and audio/HUD toggles.
- [src/audio/sfx.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/audio/sfx.js) — Zero-asset Web Audio API synthesizer for rifle shots, headshots, body hits, armor clinks, reloads, and countdown beeps.
- [src/engine/rangeBuilder.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/engine/rangeBuilder.js) — Procedural Three.js 3D range (grid floor, distance markers 10M–40M, side walls, cover crates, lighting, tracers, and impact sparks).
- [src/engine/soldierTarget.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/engine/soldierTarget.js) — Articulated 3D soldier target with `head`, `body`, and `limb` hitboxes, overhead HP bar, and Special Force K-Jump AI movement (vertical hops, mid-air crouch tuck, and air-strafe direction reversals).
- [src/engine/weaponSystem.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/engine/weaponSystem.js) — First-person rifle viewmodel, Pointer Lock mouse aiming, ADS zoom, WASD deck movement, recoil kick/recovery, and conical bullet spread + movement/jump bloom.
- [src/engine/gameSession.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/engine/gameSession.js) — Core `requestAnimationFrame` simulation loop, scenario spawning, hit registration, and telemetry aggregation.
- [src/ui/app.js](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/src/ui/app.js) — UI controller, live editors, PWA lifecycle handlers, and persistence wiring.

## Running Locally
Double-click [run_sf_aim_trainer.bat](file:///c:/Users/Anonymous/Documents/sf_aim_train_lab/run_sf_aim_trainer.bat) to start the local server on port `4173` (uses Python 3, `py`, or Node.js fallback) and open `http://localhost:4173`, or run manually:
```powershell
python -m http.server 4173 --bind 127.0.0.1
```
Then open `http://localhost:4173` in Chrome or Edge.
