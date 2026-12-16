import { SCENARIOS } from '../data/defaults.js';
import {
  clearTrainingHistory,
  deleteSensitivityConfig,
  deleteTrainingPreset,
  deleteWeaponProfile,
  exportAllData,
  getAllPersonalRecords,
  getAllStatistics,
  getSensitivityConfigs,
  getTrainingHistory,
  getTrainingPresets,
  getWeaponProfiles,
  importAllData,
  initStorage,
  recordTrainingSession,
  saveSensitivityConfig,
  saveTrainingPreset,
  saveWeaponProfile,
} from '../storage/db.js';
import { loadPrefs, savePrefs } from '../storage/prefs.js';
import { AudioEngine } from '../audio/sfx.js';
import { GameSession } from '../engine/gameSession.js';

const $ = (id) => document.getElementById(id);

const state = {
  prefs: loadPrefs(),
  weapons: [],
  sensConfigs: [],
  presets: [],
  history: [],
  records: [],
  statistics: [],
  editingWeaponId: null,
  editingSensId: null,
  editingPresetId: null,
  pendingResult: null,
  resultSaved: false,
  deferredInstallPrompt: null,
  waitingWorker: null,
  swRegistration: null,
};

const audio = new AudioEngine();
let gameSession = null;
let hitMarkerTimeout = null;
let toastTimeout = null;

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add('hidden'), 3200);
}

function getActiveWeapon() {
  return state.weapons.find((w) => w.id === state.prefs.activeWeaponId) || state.weapons[0];
}

function getActiveSens() {
  return state.sensConfigs.find((s) => s.id === state.prefs.activeSensitivityId) || state.sensConfigs[0];
}

function getActiveScenarioConfig() {
  const base = SCENARIOS.find((s) => s.id === state.prefs.activeScenarioId) || SCENARIOS[0];
  let cfg = {
    ...base,
    scenarioId: base.id,
    scenarioName: base.name,
    presetId: '',
    presetName: '',
  };
  if (state.prefs.activePresetId) {
    const preset = state.presets.find((p) => p.id === state.prefs.activePresetId);
    if (preset) {
      cfg = {
        ...base,
        ...preset,
        scenarioId: preset.scenarioId || base.id,
        scenarioName: `${base.name} (${preset.name})`,
        presetId: preset.id,
        presetName: preset.name,
      };
    }
  }
  const ov = state.prefs.enemyDistanceOverride;
  if (ov && typeof ov.minDistance === 'number' && typeof ov.maxDistance === 'number') {
    cfg.minDistance = Math.min(ov.minDistance, ov.maxDistance);
    cfg.maxDistance = Math.max(ov.minDistance, ov.maxDistance);
  }
  if (typeof state.prefs.botHpOverride === 'number' && state.prefs.botHpOverride > 0) {
    cfg.targetHp = state.prefs.botHpOverride;
  }
  const stylePref = state.prefs.botStyle || 'auto';
  cfg.botStyle = stylePref === 'auto' ? base.defaultBotStyle || 'sf' : stylePref;
  return cfg;
}

function renderCrosshair(container, config, dynamicSpreadDeg = 0) {
  container.innerHTML = '';
  if (!config) return;
  const color = config.crosshairColor || '#00ff9d';
  const size = Number(config.crosshairSize ?? 8);
  const thickness = Number(config.crosshairThickness ?? 2);
  const baseGap = Number(config.crosshairGap ?? 4);
  const spreadExtra = config.dynamicCrosshair ? Math.round(dynamicSpreadDeg * 14) : 0;
  const gap = baseGap + spreadExtra;

  if (config.crosshairDot || config.crosshairStyle === 'dot') {
    const dot = document.createElement('div');
    dot.className = 'ch-dot';
    dot.style.width = `${Math.max(2, thickness + 1)}px`;
    dot.style.height = `${Math.max(2, thickness + 1)}px`;
    dot.style.background = color;
    container.appendChild(dot);
  }

  if (config.crosshairStyle !== 'dot') {
    const arms = [
      { w: thickness, h: size, x: -thickness / 2, y: -(gap + size) },
      { w: thickness, h: size, x: -thickness / 2, y: gap },
      { w: size, h: thickness, x: -(gap + size), y: -thickness / 2 },
      { w: size, h: thickness, x: gap, y: -thickness / 2 },
    ];
    for (const arm of arms) {
      const line = document.createElement('div');
      line.className = 'ch-line';
      line.style.width = `${arm.w}px`;
      line.style.height = `${arm.h}px`;
      line.style.background = color;
      line.style.transform = `translate(${arm.x}px, ${arm.y}px)`;
      line.style.boxShadow = '0 0 2px rgba(0,0,0,0.85)';
      container.appendChild(line);
    }
  }
}

async function reloadAllData() {
  const [weapons, sensConfigs, presets, history, records, statistics] = await Promise.all([
    getWeaponProfiles(),
    getSensitivityConfigs(),
    getTrainingPresets(),
    getTrainingHistory(150),
    getAllPersonalRecords(),
    getAllStatistics(),
  ]);
  state.weapons = weapons;
  state.sensConfigs = sensConfigs;
  state.presets = presets;
  state.history = history;
  state.records = records;
  state.statistics = statistics;

  if (!state.weapons.some((w) => w.id === state.prefs.activeWeaponId) && state.weapons[0]) {
    state.prefs = savePrefs({ activeWeaponId: state.weapons[0].id });
  }
  if (!state.sensConfigs.some((s) => s.id === state.prefs.activeSensitivityId) && state.sensConfigs[0]) {
    state.prefs = savePrefs({ activeSensitivityId: state.sensConfigs[0].id });
  }
  if (!state.editingWeaponId && state.weapons[0]) {
    state.editingWeaponId = state.prefs.activeWeaponId;
  }
  if (!state.editingSensId && state.sensConfigs[0]) {
    state.editingSensId = state.prefs.activeSensitivityId;
  }
  if (!state.editingPresetId && state.presets[0]) {
    state.editingPresetId = state.presets[0].id;
  }
}

function renderPlayView() {
  const list = $('scenario-list');
  list.innerHTML = '';
  for (const sc of SCENARIOS) {
    const pb = state.records.find((r) => r.scenarioId === sc.id);
    const card = document.createElement('div');
    card.className = `scenario-card${state.prefs.activeScenarioId === sc.id ? ' selected' : ''}`;
    card.dataset.scenarioId = sc.id;
    card.innerHTML = `
      <span class="tag">${sc.shortTag}</span>
      <div class="scenario-title">${sc.name}</div>
      <div class="scenario-desc">${sc.description}</div>
      <div class="scenario-meta">
        <span>${sc.durationSec}s · ${sc.targetCount} bots · ${sc.minDistance}–${sc.maxDistance}m</span>
        <span>PB: ${pb ? pb.bestScore : '--'}</span>
      </div>
    `;
    card.addEventListener('click', () => {
      const changed = state.prefs.activeScenarioId !== sc.id;
      state.prefs = savePrefs({
        activeScenarioId: sc.id,
        ...(changed ? { enemyDistanceOverride: null, botHpOverride: null } : {}),
      });
      renderPlayView();
    });
    list.appendChild(card);
  }

  const activePb = state.records.find((r) => r.scenarioId === state.prefs.activeScenarioId);
  $('active-pb-badge').textContent = activePb
    ? `Personal Best: ${activePb.bestScore} (${activePb.bestAccuracyPct}% Acc)`
    : 'Personal Best: --';

  const weaponSelect = $('play-weapon-select');
  weaponSelect.innerHTML = state.weapons
    .map((w) => `<option value="${w.id}">${w.name} (${w.rpm} RPM)</option>`)
    .join('');
  weaponSelect.value = state.prefs.activeWeaponId;

  const sensSelect = $('play-sens-select');
  sensSelect.innerHTML = state.sensConfigs
    .map((s) => `<option value="${s.id}">${s.name} (${s.sensitivity})</option>`)
    .join('');
  sensSelect.value = state.prefs.activeSensitivityId;

  const activeSens = getActiveSens();
  if (activeSens) {
    $('play-sens-slider').value = activeSens.sensitivity;
    $('play-sens-val').textContent = `${activeSens.sensitivity}`;
  }

  const presetSelect = $('play-preset-select');
  presetSelect.innerHTML =
    '<option value="">Use Scenario Defaults</option>' +
    state.presets.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');
  presetSelect.value = state.prefs.activePresetId || '';

  const activeCfg = getActiveScenarioConfig();
  $('play-dist-min').value = activeCfg.minDistance;
  $('play-dist-min-val').textContent = `${activeCfg.minDistance}m`;
  $('play-dist-max').value = activeCfg.maxDistance;
  $('play-dist-max-val').textContent = `${activeCfg.maxDistance}m`;
  $('play-bot-hp').value = activeCfg.targetHp;
  $('play-bot-hp-val').textContent = `${activeCfg.targetHp} HP`;
  $('play-bot-style').value = state.prefs.botStyle || 'auto';
  $('play-unli-ammo').checked = Boolean(state.prefs.infiniteAmmo);
}

function bindSlider(inputId, valId, suffix = '') {
  const input = $(inputId);
  const valEl = $(valId);
  const sync = () => {
    valEl.textContent = `${input.value}${suffix}`;
  };
  input.addEventListener('input', sync);
  return sync;
}

function renderWeaponEditor() {
  const select = $('weapon-editor-select');
  select.innerHTML = state.weapons.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');
  if (!state.weapons.some((w) => w.id === state.editingWeaponId)) {
    state.editingWeaponId = state.weapons[0]?.id;
  }
  select.value = state.editingWeaponId || '';

  const w = state.weapons.find((item) => item.id === state.editingWeaponId);
  if (!w) return;

  $('delete-weapon-btn').classList.toggle('hidden', Boolean(w.builtIn));
  $('w-name').value = w.name;
  $('w-firemode').value = w.fireMode || 'auto';

  const fields = [
    ['w-rpm', 'w-rpm-val', w.rpm, ''],
    ['w-mag', 'w-mag-val', w.magSize, ''],
    ['w-dmg-body', 'w-dmg-body-val', w.damageBody, ''],
    ['w-dmg-head', 'w-dmg-head-val', w.damageHead, ''],
    ['w-recoil-v', 'w-recoil-v-val', w.recoilVertical, '°'],
    ['w-recoil-h', 'w-recoil-h-val', w.recoilHorizontal, '°'],
    ['w-recoil-rec', 'w-recoil-rec-val', w.recoilRecovery, ''],
    ['w-spread-base', 'w-spread-base-val', w.baseSpreadDeg, '°'],
    ['w-spread-ads', 'w-spread-ads-val', w.adsSpreadDeg, '°'],
    ['w-spread-shot', 'w-spread-shot-val', w.spreadPerShotDeg, '°'],
    ['w-spread-max', 'w-spread-max-val', w.maxSpreadDeg, '°'],
    ['w-spread-move', 'w-spread-move-val', w.moveSpreadDeg, '°'],
  ];
  for (const [id, valId, value, suffix] of fields) {
    $(id).value = value;
    $(valId).textContent = `${value}${suffix}`;
  }
  $('w-unli-ammo').checked = Boolean(state.prefs.infiniteAmmo);
}

function renderSensitivityEditor() {
  const select = $('sens-editor-select');
  select.innerHTML = state.sensConfigs
    .map((s) => `<option value="${s.id}">${s.name}</option>`)
    .join('');
  if (!state.sensConfigs.some((s) => s.id === state.editingSensId)) {
    state.editingSensId = state.sensConfigs[0]?.id;
  }
  select.value = state.editingSensId || '';

  const s = state.sensConfigs.find((item) => item.id === state.editingSensId);
  if (!s) return;

  $('delete-sens-btn').classList.toggle('hidden', Boolean(s.builtIn));
  $('s-name').value = s.name;
  $('s-sens').value = s.sensitivity;
  $('s-sens-val').textContent = `${s.sensitivity}`;
  $('s-ads').value = s.adsMultiplier;
  $('s-ads-val').textContent = `${s.adsMultiplier}`;
  $('s-fov').value = s.fov;
  $('s-fov-val').textContent = `${s.fov}°`;
  $('s-ch-style').value = s.crosshairStyle || 'classic';
  $('s-ch-color').value = s.crosshairColor || '#00ff9d';
  $('s-ch-size').value = s.crosshairSize ?? 8;
  $('s-ch-size-val').textContent = `${s.crosshairSize ?? 8}px`;
  $('s-ch-gap').value = s.crosshairGap ?? 4;
  $('s-ch-gap-val').textContent = `${s.crosshairGap ?? 4}px`;
  $('s-invert-y').checked = Boolean(s.invertY);
  $('s-ch-dot').checked = Boolean(s.crosshairDot);
  $('s-ch-dynamic').checked = Boolean(s.dynamicCrosshair);

  // Audio & HUD prefs
  $('pref-volume').value = state.prefs.masterVolume;
  $('pref-volume-val').textContent = `${Math.round(state.prefs.masterVolume * 100)}%`;
  $('pref-muted').checked = Boolean(state.prefs.muted);
  $('pref-tracers').checked = state.prefs.showTracers !== false;
  $('pref-viewmodel').checked = state.prefs.showViewmodel !== false;
  $('pref-fps').checked = state.prefs.showFpsCounter !== false;

  updateCrosshairPreview();
}

function readSensFormValues() {
  const base = state.sensConfigs.find((s) => s.id === state.editingSensId) || {};
  return {
    ...base,
    name: $('s-name').value.trim() || 'Custom Sensitivity',
    sensitivity: parseFloat($('s-sens').value),
    adsMultiplier: parseFloat($('s-ads').value),
    fov: parseInt($('s-fov').value, 10),
    crosshairStyle: $('s-ch-style').value,
    crosshairColor: $('s-ch-color').value,
    crosshairSize: parseInt($('s-ch-size').value, 10),
    crosshairGap: parseInt($('s-ch-gap').value, 10),
    invertY: $('s-invert-y').checked,
    crosshairDot: $('s-ch-dot').checked,
    dynamicCrosshair: $('s-ch-dynamic').checked,
  };
}

function updateCrosshairPreview() {
  renderCrosshair($('crosshair-preview'), readSensFormValues(), 0);
}

function renderPresetEditor() {
  const select = $('preset-editor-select');
  select.innerHTML = state.presets.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');
  if (!state.presets.some((p) => p.id === state.editingPresetId)) {
    state.editingPresetId = state.presets[0]?.id;
  }
  select.value = state.editingPresetId || '';

  const p = state.presets.find((item) => item.id === state.editingPresetId);
  if (!p) return;

  $('delete-preset-btn').classList.toggle('hidden', Boolean(p.builtIn));
  $('p-name').value = p.name;
  $('p-mode').value = p.movementMode || 'kjump';
  $('p-duration').value = p.durationSec;
  $('p-duration-val').textContent = `${p.durationSec}s`;
  $('p-targets').value = p.targetCount;
  $('p-targets-val').textContent = `${p.targetCount}`;
  $('p-strafe').value = p.strafeSpeed;
  $('p-strafe-val').textContent = `${p.strafeSpeed}`;
  $('p-kjump').value = p.kJumpIntensity;
  $('p-kjump-val').textContent = `${Math.round(p.kJumpIntensity * 100)}%`;
  $('p-jumpfreq').value = p.jumpFrequency;
  $('p-jumpfreq-val').textContent = `${p.jumpFrequency}`;
  $('p-hp').value = p.targetHp;
  $('p-hp-val').textContent = `${p.targetHp}`;
  $('p-dist-min').value = p.minDistance ?? 10;
  $('p-dist-min-val').textContent = `${p.minDistance ?? 10}m`;
  $('p-dist-max').value = p.maxDistance ?? 26;
  $('p-dist-max-val').textContent = `${p.maxDistance ?? 26}m`;
  $('p-hsonly').checked = Boolean(p.headshotOnly);
}

function renderStatsView() {
  const overall = state.statistics.find((s) => s.key === 'overall') || {
    sessions: 0,
    totalShots: 0,
    totalHits: 0,
    totalHeadshots: 0,
    totalKills: 0,
    totalDurationSec: 0,
  };
  const avgAcc =
    overall.totalShots > 0 ? ((overall.totalHits / overall.totalShots) * 100).toFixed(1) : '0.0';
  const avgHs =
    overall.totalHits > 0 ? ((overall.totalHeadshots / overall.totalHits) * 100).toFixed(1) : '0.0';
  const mins = Math.round(overall.totalDurationSec / 60);

  $('overall-stats-cards').innerHTML = `
    <div class="stat-box"><div class="stat-label">Sessions</div><div class="stat-value">${overall.sessions}</div></div>
    <div class="stat-box"><div class="stat-label">Total Kills</div><div class="stat-value">${overall.totalKills}</div></div>
    <div class="stat-box"><div class="stat-label">Lifetime Acc</div><div class="stat-value">${avgAcc}%</div></div>
    <div class="stat-box"><div class="stat-label">Lifetime HS %</div><div class="stat-value">${avgHs}%</div></div>
    <div class="stat-box"><div class="stat-label">Shots Fired</div><div class="stat-value">${overall.totalShots}</div></div>
    <div class="stat-box"><div class="stat-label">Range Time</div><div class="stat-value">${mins}m</div></div>
  `;

  const pbBody = $('pb-table-body');
  if (state.records.length === 0) {
    pbBody.innerHTML =
      '<tr><td colspan="7" style="color: var(--text-muted)">No personal records recorded yet. Complete and save a session!</td></tr>';
  } else {
    pbBody.innerHTML = state.records
      .map(
        (r) => `
      <tr>
        <td>${r.scenarioName}</td>
        <td class="mono">${r.bestScore}</td>
        <td class="mono">${r.bestAccuracyPct}%</td>
        <td class="mono">${r.bestHeadshotPct}%</td>
        <td class="mono">${r.bestKpm}</td>
        <td class="mono">${r.bestAvgReactionMs ? r.bestAvgReactionMs + ' ms' : '--'}</td>
        <td class="mono">${r.attempts}</td>
      </tr>`
      )
      .join('');
  }

  const histBody = $('history-table-body');
  if (state.history.length === 0) {
    histBody.innerHTML =
      '<tr><td colspan="8" style="color: var(--text-muted)">No saved training sessions yet.</td></tr>';
  } else {
    histBody.innerHTML = state.history
      .map((h) => {
        const dtStr = new Date(h.timestamp).toLocaleString();
        return `
        <tr>
          <td>${dtStr}</td>
          <td>${h.scenarioName}</td>
          <td>${h.weaponName}</td>
          <td class="mono">${h.score}</td>
          <td class="mono">${h.accuracyPct}%</td>
          <td class="mono">${h.headshotPct}%</td>
          <td class="mono">${h.kills}</td>
          <td class="mono">${h.avgReactionMs ? h.avgReactionMs + ' ms' : '--'}</td>
        </tr>`;
      })
      .join('');
  }
}

async function renderDiagnostics() {
  const swState = state.swRegistration?.active
    ? 'Active'
    : state.swRegistration?.installing
    ? 'Installing'
    : 'Not Registered';
  let cacheKeys = [];
  let cachedCount = 0;
  if ('caches' in window) {
    cacheKeys = await caches.keys();
    for (const k of cacheKeys) {
      const c = await caches.open(k);
      const reqs = await c.keys();
      cachedCount += reqs.length;
    }
  }
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  $('pwa-diagnostics').innerHTML = `
    Network State: ${navigator.onLine ? 'ONLINE' : 'OFFLINE'}<br>
    Display Mode: ${standalone ? 'Standalone PWA Window' : 'Browser Tab'}<br>
    Service Worker: ${swState}<br>
    Cache Buckets: ${cacheKeys.join(', ') || 'None'}<br>
    Cached Files: ${cachedCount}<br>
    IndexedDB Weapons: ${state.weapons.length}<br>
    IndexedDB Sens Profiles: ${state.sensConfigs.length}<br>
    IndexedDB Presets: ${state.presets.length}<br>
    IndexedDB History Rows: ${state.history.length}
  `;
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
  });
  if (tabName === 'stats') renderStatsView();
  if (tabName === 'backup') renderDiagnostics();
}

function startTrainingSession() {
  const scenarioConfig = getActiveScenarioConfig();
  const weapon = getActiveWeapon();
  const sens = getActiveSens();
  audio.setSettings({ volume: state.prefs.masterVolume, muted: state.prefs.muted });

  $('menu-shell').classList.add('hidden');
  $('arena-stage').classList.remove('hidden');
  $('pause-overlay').classList.add('hidden');
  $('results-overlay').classList.add('hidden');
  $('hud-fps').classList.toggle('hidden', state.prefs.showFpsCounter === false);

  renderCrosshair($('hud-crosshair'), sens, 0);

  if (!gameSession) {
    gameSession = new GameSession($('game-canvas'), audio, {
      onHudUpdate: handleHudUpdate,
      onHitMarker: handleHitMarker,
      onPauseChange: handlePauseChange,
      onFinish: handleSessionFinish,
    });
  }

  gameSession.start({
    scenarioConfig,
    weapon: { ...weapon },
    sensConfig: { ...sens },
    prefs: { ...state.prefs },
  });
}

function handleHudUpdate(hud) {
  $('hud-time').textContent = `${hud.stats.timeLeftSec.toFixed(1)}s`;
  $('hud-score').textContent = `${hud.stats.score}`;
  $('hud-kills').textContent = `${hud.stats.kills}`;
  $('hud-acc').textContent = `${hud.stats.accuracyPct.toFixed(1)}%`;
  $('hud-hs').textContent = `${hud.stats.headshotPct.toFixed(1)}%`;
  $('hud-streak').textContent = `${hud.stats.streak}`;
  $('hud-fps').textContent = `${hud.fps} FPS`;
  $('hud-weapon-name').textContent = gameSession.activeWeapon.name;
  $('hud-ammo').textContent = hud.infiniteAmmo ? `∞ / ${hud.magSize}` : `${hud.ammo} / ${hud.magSize}`;
  $('hud-reload-status').textContent = hud.isReloading
    ? `RELOADING (${hud.reloadTimer.toFixed(1)}s)`
    : `${hud.isKJumping ? 'K-JUMP · ' : ''}${hud.infiniteAmmo ? 'UNLI AMMO · ' : ''}Spread: ${hud.spreadDeg.toFixed(2)}°`;

  if (gameSession.activeSens?.dynamicCrosshair) {
    renderCrosshair($('hud-crosshair'), gameSession.activeSens, hud.isAds ? 0 : hud.spreadDeg);
  }
}

function handleHitMarker({ hit, headshot, armored }) {
  const el = $('hit-marker');
  el.classList.remove('headshot', 'armored');
  if (armored) el.classList.add('armored');
  else if (headshot) el.classList.add('headshot');
  el.classList.add('active');
  clearTimeout(hitMarkerTimeout);
  hitMarkerTimeout = setTimeout(() => el.classList.remove('active'), hit ? 110 : 80);
}

function handlePauseChange(paused) {
  $('pause-overlay').classList.toggle('hidden', !paused);
  if (paused && gameSession) {
    const w = gameSession.activeWeapon;
    const s = gameSession.activeSens;
    $('pause-recoil-v').value = w.recoilVertical;
    $('pause-recoil-v-val').textContent = `${w.recoilVertical}°`;
    $('pause-recoil-h').value = w.recoilHorizontal;
    $('pause-recoil-h-val').textContent = `${w.recoilHorizontal}°`;
    $('pause-sens').value = s.sensitivity;
    $('pause-sens-val').textContent = `${s.sensitivity}`;
    $('pause-unli-ammo').checked = Boolean(state.prefs.infiniteAmmo);
  }
}

function handleSessionFinish(summary, aborted) {
  if (aborted) {
    $('arena-stage').classList.add('hidden');
    $('pause-overlay').classList.add('hidden');
    $('menu-shell').classList.remove('hidden');
    renderPlayView();
    return;
  }

  const scenarioConfig = getActiveScenarioConfig();
  const weapon = gameSession.activeWeapon;
  const sens = gameSession.activeSens;

  state.pendingResult = {
    scenarioId: scenarioConfig.scenarioId,
    scenarioName: scenarioConfig.scenarioName,
    presetId: scenarioConfig.presetId,
    presetName: scenarioConfig.presetName,
    weaponId: weapon.id,
    weaponName: weapon.name,
    sensitivityId: sens.id,
    sensitivityValue: sens.sensitivity,
    durationSec: Math.max(1, Math.round(summary.elapsedSec)),
    shotsFired: summary.shotsFired,
    hits: summary.hits,
    headshots: summary.headshots,
    kills: summary.kills,
    damage: summary.damage,
    score: summary.score,
    accuracyPct: summary.accuracyPct,
    headshotPct: summary.headshotPct,
    kpm: summary.kpm,
    avgReactionMs: summary.avgReactionMs,
    maxStreak: summary.maxStreak,
    recoilSettingsSnapshot: {
      recoilVertical: weapon.recoilVertical,
      recoilHorizontal: weapon.recoilHorizontal,
      recoilRecovery: weapon.recoilRecovery,
    },
  };
  state.resultSaved = false;

  const prevPb = state.records.find((r) => r.scenarioId === state.pendingResult.scenarioId);
  const isNewPb = !prevPb || state.pendingResult.score > prevPb.bestScore;
  $('results-pb-tag').classList.toggle('hidden', !isNewPb);
  $('results-subtitle').textContent = `${state.pendingResult.scenarioName} · ${state.pendingResult.weaponName} · ${state.pendingResult.durationSec}s`;

  $('results-stats-grid').innerHTML = `
    <div class="stat-box"><div class="stat-label">Score</div><div class="stat-value">${summary.score}</div></div>
    <div class="stat-box"><div class="stat-label">Accuracy</div><div class="stat-value">${summary.accuracyPct}%</div></div>
    <div class="stat-box"><div class="stat-label">Headshot %</div><div class="stat-value">${summary.headshotPct}%</div></div>
    <div class="stat-box"><div class="stat-label">Kills / KPM</div><div class="stat-value">${summary.kills} (${summary.kpm})</div></div>
    <div class="stat-box"><div class="stat-label">Avg Reaction</div><div class="stat-value">${summary.avgReactionMs ? summary.avgReactionMs + 'ms' : '--'}</div></div>
    <div class="stat-box"><div class="stat-label">Max Streak</div><div class="stat-value">${summary.maxStreak}</div></div>
  `;

  $('results-save-status').textContent = 'Ready to save to IndexedDB Training History';
  $('save-session-btn').disabled = false;
  $('save-session-btn').textContent = 'Save Session to History';

  $('pause-overlay').classList.add('hidden');
  $('results-overlay').classList.remove('hidden');
}

function updateOnlinePill() {
  const pill = $('net-status-pill');
  const txt = $('net-status-text');
  if (navigator.onLine) {
    pill.classList.add('online');
    pill.classList.remove('offline');
    txt.textContent = 'Online';
  } else {
    pill.classList.remove('online');
    pill.classList.add('offline');
    txt.textContent = 'Offline Mode';
  }
}

async function setupPWA() {
  updateOnlinePill();
  window.addEventListener('online', updateOnlinePill);
  window.addEventListener('offline', updateOnlinePill);

  const standalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) {
    $('pwa-mode-pill').classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    $('install-pwa-btn').classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    $('install-pwa-btn').classList.add('hidden');
    $('pwa-mode-pill').classList.remove('hidden');
    showToast('SF Aim Trainer installed! Ready for standalone offline play.');
  });

  $('install-pwa-btn').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const choice = await state.deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      $('install-pwa-btn').classList.add('hidden');
    }
    state.deferredInstallPrompt = null;
  });

  if (!('serviceWorker' in navigator)) {
    $('sw-status-text').textContent = 'SW Unsupported';
    return;
  }

  try {
    const reg = await navigator.serviceWorker.register('./service-worker.js');
    state.swRegistration = reg;

    const markReady = () => {
      $('sw-status-pill').classList.add('ready');
      $('sw-status-text').textContent = 'Offline Ready';
    };

    if (reg.active) {
      markReady();
    }

    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      $('sw-status-text').textContent = 'Caching Assets...';
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') {
          if (navigator.serviceWorker.controller) {
            state.waitingWorker = worker;
            $('sw-update-banner').classList.remove('hidden');
          } else {
            markReady();
            showToast('All 3D assets cached for offline use!');
          }
        } else if (worker.state === 'activated') {
          markReady();
        }
      });
    });

    if (reg.waiting && navigator.serviceWorker.controller) {
      state.waitingWorker = reg.waiting;
      $('sw-update-banner').classList.remove('hidden');
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    });

    $('apply-update-btn').addEventListener('click', () => {
      if (state.waitingWorker) {
        state.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
    });
  } catch (err) {
    console.warn('Service worker registration failed:', err);
    $('sw-status-text').textContent = 'Cache Error';
  }
}

function wireUIEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('play-weapon-select').addEventListener('change', (e) => {
    state.prefs = savePrefs({ activeWeaponId: e.target.value });
  });
  $('play-sens-select').addEventListener('change', (e) => {
    state.prefs = savePrefs({ activeSensitivityId: e.target.value });
    renderPlayView();
  });

  $('play-sens-slider').addEventListener('input', (e) => {
    $('play-sens-val').textContent = `${e.target.value}`;
  });
  $('play-sens-slider').addEventListener('change', async (e) => {
    const activeSens = getActiveSens();
    if (!activeSens) return;
    const nextSens = { ...activeSens, sensitivity: parseFloat(e.target.value) };
    await saveSensitivityConfig(nextSens);
    await reloadAllData();
    renderPlayView();
    renderSensitivityEditor();
    showToast(`Saved mouse sensitivity (${nextSens.sensitivity}) to IndexedDB.`);
  });

  const setInfiniteAmmo = (enabled) => {
    state.prefs = savePrefs({ infiniteAmmo: Boolean(enabled) });
    $('play-unli-ammo').checked = Boolean(enabled);
    $('w-unli-ammo').checked = Boolean(enabled);
    $('pause-unli-ammo').checked = Boolean(enabled);
    if (gameSession) {
      gameSession.updateLiveSettings({ prefs: state.prefs });
    }
  };
  $('play-unli-ammo').addEventListener('change', (e) => setInfiniteAmmo(e.target.checked));
  $('w-unli-ammo').addEventListener('change', (e) => setInfiniteAmmo(e.target.checked));
  $('pause-unli-ammo').addEventListener('change', (e) => setInfiniteAmmo(e.target.checked));
  $('play-preset-select').addEventListener('change', (e) => {
    state.prefs = savePrefs({
      activePresetId: e.target.value,
      enemyDistanceOverride: null,
      botHpOverride: null,
    });
    renderPlayView();
  });

  const syncPlayDistances = (changedMin) => {
    let near = parseInt($('play-dist-min').value, 10);
    let far = parseInt($('play-dist-max').value, 10);
    if (changedMin && near > far) {
      far = near;
      $('play-dist-max').value = far;
    } else if (!changedMin && far < near) {
      near = far;
      $('play-dist-min').value = near;
    }
    $('play-dist-min-val').textContent = `${near}m`;
    $('play-dist-max-val').textContent = `${far}m`;
    state.prefs = savePrefs({
      enemyDistanceOverride: { minDistance: near, maxDistance: far },
    });
  };
  $('play-dist-min').addEventListener('input', () => syncPlayDistances(true));
  $('play-dist-max').addEventListener('input', () => syncPlayDistances(false));
  $('play-bot-hp').addEventListener('input', (e) => {
    const hp = parseInt(e.target.value, 10);
    $('play-bot-hp-val').textContent = `${hp} HP`;
    state.prefs = savePrefs({ botHpOverride: hp });
  });
  $('play-bot-style').addEventListener('change', (e) => {
    state.prefs = savePrefs({ botStyle: e.target.value });
  });
  $('play-dist-reset-btn').addEventListener('click', () => {
    state.prefs = savePrefs({ enemyDistanceOverride: null, botHpOverride: null });
    renderPlayView();
    showToast('Reset enemy distance and Bot HP to scenario defaults.');
  });

  $('start-training-btn').addEventListener('click', startTrainingSession);

  // Weapon editor sliders
  bindSlider('w-rpm', 'w-rpm-val');
  bindSlider('w-mag', 'w-mag-val');
  bindSlider('w-dmg-body', 'w-dmg-body-val');
  bindSlider('w-dmg-head', 'w-dmg-head-val');
  bindSlider('w-recoil-v', 'w-recoil-v-val', '°');
  bindSlider('w-recoil-h', 'w-recoil-h-val', '°');
  bindSlider('w-recoil-rec', 'w-recoil-rec-val');
  bindSlider('w-spread-base', 'w-spread-base-val', '°');
  bindSlider('w-spread-ads', 'w-spread-ads-val', '°');
  bindSlider('w-spread-shot', 'w-spread-shot-val', '°');
  bindSlider('w-spread-max', 'w-spread-max-val', '°');
  bindSlider('w-spread-move', 'w-spread-move-val', '°');

  $('weapon-editor-select').addEventListener('change', (e) => {
    state.editingWeaponId = e.target.value;
    renderWeaponEditor();
  });

  $('new-weapon-btn').addEventListener('click', async () => {
    const src = state.weapons.find((w) => w.id === state.editingWeaponId) || state.weapons[0];
    const clone = {
      ...src,
      id: `weapon_${Date.now()}`,
      name: `${src.name} Custom`,
      builtIn: false,
    };
    await saveWeaponProfile(clone);
    await reloadAllData();
    state.editingWeaponId = clone.id;
    state.prefs = savePrefs({ activeWeaponId: clone.id });
    renderWeaponEditor();
    renderPlayView();
    showToast('Created custom weapon profile.');
  });

  $('save-weapon-btn').addEventListener('click', async () => {
    const existing = state.weapons.find((w) => w.id === state.editingWeaponId);
    if (!existing) return;
    const updated = {
      ...existing,
      name: $('w-name').value.trim() || existing.name,
      fireMode: $('w-firemode').value,
      rpm: parseInt($('w-rpm').value, 10),
      magSize: parseInt($('w-mag').value, 10),
      damageBody: parseInt($('w-dmg-body').value, 10),
      damageHead: parseInt($('w-dmg-head').value, 10),
      recoilVertical: parseFloat($('w-recoil-v').value),
      recoilHorizontal: parseFloat($('w-recoil-h').value),
      recoilRecovery: parseFloat($('w-recoil-rec').value),
      baseSpreadDeg: parseFloat($('w-spread-base').value),
      adsSpreadDeg: parseFloat($('w-spread-ads').value),
      spreadPerShotDeg: parseFloat($('w-spread-shot').value),
      maxSpreadDeg: parseFloat($('w-spread-max').value),
      moveSpreadDeg: parseFloat($('w-spread-move').value),
    };
    await saveWeaponProfile(updated);
    await reloadAllData();
    renderWeaponEditor();
    renderPlayView();
    showToast(`Saved "${updated.name}" to IndexedDB.`);
  });

  $('delete-weapon-btn').addEventListener('click', async () => {
    const existing = state.weapons.find((w) => w.id === state.editingWeaponId);
    if (!existing || existing.builtIn) return;
    await deleteWeaponProfile(existing.id);
    await reloadAllData();
    state.editingWeaponId = state.weapons[0]?.id;
    renderWeaponEditor();
    renderPlayView();
    showToast('Deleted custom weapon profile.');
  });

  // Sensitivity editor
  bindSlider('s-sens', 's-sens-val');
  bindSlider('s-ads', 's-ads-val');
  bindSlider('s-fov', 's-fov-val', '°');
  bindSlider('s-ch-size', 's-ch-size-val', 'px');
  bindSlider('s-ch-gap', 's-ch-gap-val', 'px');

  for (const id of ['s-ch-style', 's-ch-color', 's-ch-size', 's-ch-gap', 's-ch-dot', 's-ch-dynamic']) {
    $(id).addEventListener('input', updateCrosshairPreview);
    $(id).addEventListener('change', updateCrosshairPreview);
  }

  $('sens-editor-select').addEventListener('change', (e) => {
    state.editingSensId = e.target.value;
    renderSensitivityEditor();
  });

  $('new-sens-btn').addEventListener('click', async () => {
    const src = state.sensConfigs.find((s) => s.id === state.editingSensId) || state.sensConfigs[0];
    const clone = {
      ...src,
      id: `sens_${Date.now()}`,
      name: `${src.name} Custom`,
      builtIn: false,
    };
    await saveSensitivityConfig(clone);
    await reloadAllData();
    state.editingSensId = clone.id;
    state.prefs = savePrefs({ activeSensitivityId: clone.id });
    renderSensitivityEditor();
    renderPlayView();
    showToast('Created custom sensitivity config.');
  });

  $('save-sens-btn').addEventListener('click', async () => {
    const updated = readSensFormValues();
    await saveSensitivityConfig(updated);
    await reloadAllData();
    renderSensitivityEditor();
    renderPlayView();
    showToast(`Saved "${updated.name}" to IndexedDB.`);
  });

  $('delete-sens-btn').addEventListener('click', async () => {
    const existing = state.sensConfigs.find((s) => s.id === state.editingSensId);
    if (!existing || existing.builtIn) return;
    await deleteSensitivityConfig(existing.id);
    await reloadAllData();
    state.editingSensId = state.sensConfigs[0]?.id;
    renderSensitivityEditor();
    renderPlayView();
    showToast('Deleted custom sensitivity config.');
  });

  // Preferences (LocalStorage)
  $('pref-volume').addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    $('pref-volume-val').textContent = `${Math.round(val * 100)}%`;
    state.prefs = savePrefs({ masterVolume: val });
    audio.setSettings({ volume: val });
  });
  $('pref-muted').addEventListener('change', (e) => {
    state.prefs = savePrefs({ muted: e.target.checked });
    audio.setSettings({ muted: e.target.checked });
  });
  $('pref-tracers').addEventListener('change', (e) => {
    state.prefs = savePrefs({ showTracers: e.target.checked });
  });
  $('pref-viewmodel').addEventListener('change', (e) => {
    state.prefs = savePrefs({ showViewmodel: e.target.checked });
  });
  $('pref-fps').addEventListener('change', (e) => {
    state.prefs = savePrefs({ showFpsCounter: e.target.checked });
  });

  // Preset editor
  bindSlider('p-duration', 'p-duration-val', 's');
  bindSlider('p-targets', 'p-targets-val');
  bindSlider('p-strafe', 'p-strafe-val');
  bindSlider('p-jumpfreq', 'p-jumpfreq-val');
  bindSlider('p-hp', 'p-hp-val');
  const syncPresetDistances = (changedMin) => {
    let near = parseInt($('p-dist-min').value, 10);
    let far = parseInt($('p-dist-max').value, 10);
    if (changedMin && near > far) {
      far = near;
      $('p-dist-max').value = far;
    } else if (!changedMin && far < near) {
      near = far;
      $('p-dist-min').value = near;
    }
    $('p-dist-min-val').textContent = `${near}m`;
    $('p-dist-max-val').textContent = `${far}m`;
  };
  $('p-dist-min').addEventListener('input', () => syncPresetDistances(true));
  $('p-dist-max').addEventListener('input', () => syncPresetDistances(false));
  $('p-kjump').addEventListener('input', () => {
    $('p-kjump-val').textContent = `${Math.round(parseFloat($('p-kjump').value) * 100)}%`;
  });

  $('preset-editor-select').addEventListener('change', (e) => {
    state.editingPresetId = e.target.value;
    renderPresetEditor();
  });

  $('new-preset-btn').addEventListener('click', async () => {
    const src = state.presets.find((p) => p.id === state.editingPresetId) || state.presets[0];
    const clone = {
      ...src,
      id: `preset_${Date.now()}`,
      name: `${src.name} Custom`,
      builtIn: false,
    };
    await saveTrainingPreset(clone);
    await reloadAllData();
    state.editingPresetId = clone.id;
    renderPresetEditor();
    renderPlayView();
    showToast('Created custom training preset.');
  });

  $('save-preset-btn').addEventListener('click', async () => {
    const existing = state.presets.find((p) => p.id === state.editingPresetId);
    if (!existing) return;
    const updated = {
      ...existing,
      name: $('p-name').value.trim() || existing.name,
      movementMode: $('p-mode').value,
      durationSec: parseInt($('p-duration').value, 10),
      targetCount: parseInt($('p-targets').value, 10),
      strafeSpeed: parseFloat($('p-strafe').value),
      kJumpIntensity: parseFloat($('p-kjump').value),
      jumpFrequency: parseFloat($('p-jumpfreq').value),
      targetHp: parseInt($('p-hp').value, 10),
      minDistance: Math.min(parseInt($('p-dist-min').value, 10), parseInt($('p-dist-max').value, 10)),
      maxDistance: Math.max(parseInt($('p-dist-min').value, 10), parseInt($('p-dist-max').value, 10)),
      headshotOnly: $('p-hsonly').checked,
    };
    await saveTrainingPreset(updated);
    await reloadAllData();
    renderPresetEditor();
    renderPlayView();
    showToast(`Saved preset "${updated.name}" to IndexedDB.`);
  });

  $('delete-preset-btn').addEventListener('click', async () => {
    const existing = state.presets.find((p) => p.id === state.editingPresetId);
    if (!existing || existing.builtIn) return;
    await deleteTrainingPreset(existing.id);
    await reloadAllData();
    state.editingPresetId = state.presets[0]?.id;
    renderPresetEditor();
    renderPlayView();
    showToast('Deleted custom preset.');
  });

  // Pause overlay controls
  bindSlider('pause-recoil-v', 'pause-recoil-v-val', '°');
  bindSlider('pause-recoil-h', 'pause-recoil-h-val', '°');
  bindSlider('pause-sens', 'pause-sens-val');

  const applyPauseLiveChanges = () => {
    if (!gameSession) return;
    gameSession.activeWeapon.recoilVertical = parseFloat($('pause-recoil-v').value);
    gameSession.activeWeapon.recoilHorizontal = parseFloat($('pause-recoil-h').value);
    gameSession.activeSens.sensitivity = parseFloat($('pause-sens').value);
    state.prefs = savePrefs({ infiniteAmmo: $('pause-unli-ammo').checked });
    gameSession.updateLiveSettings({
      weapon: gameSession.activeWeapon,
      sensConfig: gameSession.activeSens,
      prefs: state.prefs,
    });
  };
  $('pause-recoil-v').addEventListener('input', applyPauseLiveChanges);
  $('pause-recoil-h').addEventListener('input', applyPauseLiveChanges);
  $('pause-sens').addEventListener('input', applyPauseLiveChanges);

  $('save-pause-tweaks-btn').addEventListener('click', async () => {
    applyPauseLiveChanges();
    await saveWeaponProfile(gameSession.activeWeapon);
    await saveSensitivityConfig(gameSession.activeSens);
    await reloadAllData();
    renderWeaponEditor();
    renderSensitivityEditor();
    renderPlayView();
    showToast('Saved live recoil & sensitivity tweaks to IndexedDB.');
  });

  $('resume-btn').addEventListener('click', () => {
    applyPauseLiveChanges();
    gameSession?.resume();
  });
  $('finish-early-btn').addEventListener('click', () => gameSession?.finishSession(false));
  $('abort-session-btn').addEventListener('click', () => gameSession?.finishSession(true));

  // Results overlay controls
  $('save-session-btn').addEventListener('click', async () => {
    if (!state.pendingResult || state.resultSaved) return;
    const { personalRecord, isNewScoreRecord } = await recordTrainingSession(state.pendingResult);
    state.resultSaved = true;
    await reloadAllData();
    renderPlayView();
    $('save-session-btn').disabled = true;
    $('save-session-btn').textContent = 'Session Saved';
    $('results-save-status').textContent = `Saved to IndexedDB (PB: ${personalRecord.bestScore})`;
    if (isNewScoreRecord) {
      $('results-pb-tag').classList.remove('hidden');
    }
    showToast('Training session saved locally!');
  });

  $('play-again-btn').addEventListener('click', () => startTrainingSession());
  $('results-menu-btn').addEventListener('click', () => {
    $('results-overlay').classList.add('hidden');
    $('arena-stage').classList.add('hidden');
    $('menu-shell').classList.remove('hidden');
    renderPlayView();
  });

  // Stats & Backup controls
  $('clear-history-btn').addEventListener('click', async () => {
    await clearTrainingHistory();
    await reloadAllData();
    renderStatsView();
    renderPlayView();
    showToast('Cleared local training history & records.');
  });

  $('export-backup-btn').addEventListener('click', async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.href = url;
    a.download = `sf-aim-trainer-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported local backup JSON.');
  });

  $('import-backup-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const mode = $('import-merge-checkbox').checked ? 'merge' : 'replace';
      const { importedCount } = await importAllData(parsed, mode);
      state.prefs = loadPrefs();
      await reloadAllData();
      renderPlayView();
      renderWeaponEditor();
      renderSensitivityEditor();
      renderPresetEditor();
      renderDiagnostics();
      showToast(`Imported ${importedCount} records (${mode}).`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  });

  $('refresh-diag-btn').addEventListener('click', renderDiagnostics);
}

async function bootstrap() {
  await initStorage();
  await reloadAllData();
  wireUIEvents();
  renderPlayView();
  renderWeaponEditor();
  renderSensitivityEditor();
  renderPresetEditor();
  await setupPWA();
  await renderDiagnostics();
}

bootstrap().catch((err) => {
  console.error('Failed to bootstrap SF Aim Trainer:', err);
  showToast(`Startup error: ${err.message}`);
});
