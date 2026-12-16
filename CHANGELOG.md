# CHANGELOG.md

## [1.0.7] - 2026-12-16
### Added
- Added **CS:GO Counter-Strafe** scenario (`csgo_bots`) and `csgo` AI movement mode (`A-D counter-strafe peeks`, sharp `shot-stops`, and `tactical crouch-peeks`).
- Added CS:GO **CT (Counter-Terrorist)** and **T (Terrorist)** 3D bot model styles in `src/engine/soldierTarget.js` plus a `Bot Model Style` selector (`Scenario Default`, `CS:GO Bots (CT & T)`, `CS:GO CT`, `CS:GO T`, `SF Tactical`) on the `Training Range` launch bar and in `Custom Presets`.
- Bumped Service Worker cache to `sf-aim-trainer-v1.0.7`.

## [1.0.6] - 2026-12-14
### Added
- Added a `Bot HP` slider (`20–300 HP`, step `10`) directly in the `Training Range` launch bar (persisted via `botHpOverride` in `localStorage` and cleared by `Reset Range` or scenario/preset switches), and expanded the `Custom Presets` `Bot / Soldier HP` range to `20–300`.
- Bumped Service Worker cache to `sf-aim-trainer-v1.0.6`.

## [1.0.5] - 2026-12-13
### Added
- Added `run_sf_aim_trainer.bat` one-click Windows server launcher on `http://localhost:4173` (auto-detects `python`, `py`, or `node` fallback).

## [1.0.4] - 2026-12-13
### Added
- Added Shift-hold auto K-Jump (`ShiftLeft` / `ShiftRight`) for the player character in `src/engine/weaponSystem.js` with continuous hop triggers, faster K-Jump strafe speed (`5.9 m/s`), mid-air camera crouch tuck, and `K-JUMP` HUD status indicator.
- Slightly increased AI K-Jump speed, jump impulse, and gravity tempo in `src/engine/soldierTarget.js` and `src/data/defaults.js` (`kjump_duel` and `preset_kjump_pro`).
- Bumped Service Worker cache to `sf-aim-trainer-v1.0.4`.

## [1.0.3] - 2026-12-13
### Added
- Added a quick `Mouse Sensitivity` slider directly in the `Training Range` launch bar, persisted to the active sensitivity profile in IndexedDB.
- Added an `Unlimited Ammo` (`infiniteAmmo`) setting across the `Training Range` launch bar, `Weapon & Recoil` tab, and `Training Paused` overlay, persisted in LocalStorage and reflected in the 3D arena HUD (`∞ / Mag`, `UNLI AMMO`).
- Bumped Service Worker cache to `sf-aim-trainer-v1.0.3`.

## [1.0.2] - 2026-12-13
### Added
- Added Enemy Near Distance (`minDistance`) and Enemy Far Distance (`maxDistance`) sliders in both the `Training Range` launch bar (with `Reset Range` button and LocalStorage persistence) and the `Custom Presets` IndexedDB editor.
- Added fallback aiming (`unlockedAimMode`) and `KeyF` trigger support in `src/engine/gameSession.js` when browser Pointer Lock is unavailable or rejected.
- Bumped Service Worker cache to `sf-aim-trainer-v1.0.2`.

## [1.0.0] - 2026-12-13
### Added
- Built complete offline-first 3D FPS Aim Trainer Progressive Web Application (`index.html`, `styles/main.css`, `src/`).
- Bundled Three.js `0.187.0` ES modules locally in `vendor/three/` with zero external runtime CDN requests.
- Generated local PNG (`192x192`, `512x512`, `maskable 512x512`) and SVG PWA icons in `icons/`.
- Implemented `manifest.json` and `service-worker.js` with full asset precaching, offline navigation fallback, `beforeinstallprompt` install flow, and `SKIP_WAITING` update handling.
- Implemented IndexedDB persistence (`sf_aim_trainer_db`) for `trainingHistory`, `personalRecords`, `statistics`, `weaponProfiles`, `sensitivityConfigs`, and `trainingPresets`, plus LocalStorage UI preferences (`prefs.js`) and JSON backup export/import.
- Built 3D tactical shooting range (`rangeBuilder.js`), articulated soldier targets with Special Force K-Jump AI movement (`soldierTarget.js`), weapon recoil/spread physics (`weaponSystem.js`), procedural Web Audio SFX (`sfx.js`), and 5 training scenarios (`kjump_duel`, `static_flick`, `strafe_track`, `multi_rush`, `headshot_only`).
- Added `PROJECT_MEMORY.md` documenting the offline-first architecture and module map.
