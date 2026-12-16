const STORAGE_KEY = 'sf_aim_trainer_prefs_v1';

const DEFAULT_PREFS = {
  activeScenarioId: 'kjump_duel',
  activeWeaponId: 'm4a1',
  activeSensitivityId: 'sf_balanced',
  activePresetId: '',
  enemyDistanceOverride: null,
  botHpOverride: null,
  botStyle: 'auto',
  infiniteAmmo: false,
  masterVolume: 0.65,
  muted: false,
  showTracers: true,
  showHitMarkers: true,
  showViewmodel: true,
  showFpsCounter: true,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(partial) {
  const merged = { ...loadPrefs(), ...partial };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore quota errors in restricted modes
  }
  return merged;
}

export function resetPrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PREFS));
  } catch {
    // Ignore
  }
  return { ...DEFAULT_PREFS };
}
