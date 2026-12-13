import {
  DEFAULT_SENSITIVITY_CONFIGS,
  DEFAULT_TRAINING_PRESETS,
  DEFAULT_WEAPONS,
} from '../data/defaults.js';
import { loadPrefs, savePrefs } from './prefs.js';

const DB_NAME = 'sf_aim_trainer_db';
const DB_VERSION = 1;

export const STORES = {
  TRAINING_HISTORY: 'trainingHistory',
  PERSONAL_RECORDS: 'personalRecords',
  STATISTICS: 'statistics',
  WEAPON_PROFILES: 'weaponProfiles',
  SENSITIVITY_CONFIGS: 'sensitivityConfigs',
  TRAINING_PRESETS: 'trainingPresets',
};

let dbPromise = null;

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.TRAINING_HISTORY)) {
        const store = db.createObjectStore(STORES.TRAINING_HISTORY, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('scenarioId', 'scenarioId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.PERSONAL_RECORDS)) {
        db.createObjectStore(STORES.PERSONAL_RECORDS, { keyPath: 'scenarioId' });
      }

      if (!db.objectStoreNames.contains(STORES.STATISTICS)) {
        db.createObjectStore(STORES.STATISTICS, { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains(STORES.WEAPON_PROFILES)) {
        db.createObjectStore(STORES.WEAPON_PROFILES, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORES.SENSITIVITY_CONFIGS)) {
        db.createObjectStore(STORES.SENSITIVITY_CONFIGS, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORES.TRAINING_PRESETS)) {
        db.createObjectStore(STORES.TRAINING_PRESETS, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

function runTx(storeName, mode, operation) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = operation(store);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => {
          if (result && typeof result === 'object' && 'result' in result) {
            resolve(result.result);
          } else {
            resolve(result);
          }
        };
        tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      })
  );
}

export function getAll(storeName) {
  return runTx(storeName, 'readonly', (store) => store.getAll());
}

export function getByKey(storeName, key) {
  return runTx(storeName, 'readonly', (store) => store.get(key));
}

export function putItem(storeName, item) {
  return runTx(storeName, 'readwrite', (store) => store.put(item));
}

export function deleteItem(storeName, key) {
  return runTx(storeName, 'readwrite', (store) => store.delete(key));
}

export function clearStore(storeName) {
  return runTx(storeName, 'readwrite', (store) => store.clear());
}

export async function initStorage() {
  await openDatabase();

  const [weapons, sensConfigs, presets, overallStats] = await Promise.all([
    getAll(STORES.WEAPON_PROFILES),
    getAll(STORES.SENSITIVITY_CONFIGS),
    getAll(STORES.TRAINING_PRESETS),
    getByKey(STORES.STATISTICS, 'overall'),
  ]);

  if (weapons.length === 0) {
    for (const w of DEFAULT_WEAPONS) {
      await putItem(STORES.WEAPON_PROFILES, w);
    }
  }

  if (sensConfigs.length === 0) {
    for (const s of DEFAULT_SENSITIVITY_CONFIGS) {
      await putItem(STORES.SENSITIVITY_CONFIGS, s);
    }
  }

  if (presets.length === 0) {
    for (const p of DEFAULT_TRAINING_PRESETS) {
      await putItem(STORES.TRAINING_PRESETS, p);
    }
  }

  if (!overallStats) {
    await putItem(STORES.STATISTICS, createEmptyStats('overall'));
  }
}

function createEmptyStats(key) {
  return {
    key,
    sessions: 0,
    totalDurationSec: 0,
    totalShots: 0,
    totalHits: 0,
    totalHeadshots: 0,
    totalKills: 0,
    totalDamage: 0,
    totalScore: 0,
    updatedAt: Date.now(),
  };
}

export async function recordTrainingSession(session) {
  const entry = {
    id: session.id || `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: session.timestamp || Date.now(),
    scenarioId: session.scenarioId,
    scenarioName: session.scenarioName,
    presetId: session.presetId || '',
    presetName: session.presetName || '',
    weaponId: session.weaponId,
    weaponName: session.weaponName,
    sensitivityId: session.sensitivityId,
    sensitivityValue: session.sensitivityValue,
    durationSec: session.durationSec,
    shotsFired: session.shotsFired,
    hits: session.hits,
    headshots: session.headshots,
    kills: session.kills,
    damage: session.damage,
    score: session.score,
    accuracyPct: session.accuracyPct,
    headshotPct: session.headshotPct,
    kpm: session.kpm,
    avgReactionMs: session.avgReactionMs,
    maxStreak: session.maxStreak,
    recoilSettingsSnapshot: session.recoilSettingsSnapshot || null,
  };

  await putItem(STORES.TRAINING_HISTORY, entry);

  // Update personal records for scenario
  const existingRecord = await getByKey(STORES.PERSONAL_RECORDS, entry.scenarioId);
  const isNewScoreRecord = !existingRecord || entry.score > existingRecord.bestScore;
  const updatedRecord = {
    scenarioId: entry.scenarioId,
    scenarioName: entry.scenarioName,
    bestScore: Math.max(existingRecord?.bestScore || 0, entry.score),
    bestAccuracyPct: Math.max(existingRecord?.bestAccuracyPct || 0, entry.accuracyPct),
    bestHeadshotPct: Math.max(existingRecord?.bestHeadshotPct || 0, entry.headshotPct),
    bestKpm: Math.max(existingRecord?.bestKpm || 0, entry.kpm),
    bestAvgReactionMs:
      entry.avgReactionMs > 0
        ? existingRecord?.bestAvgReactionMs > 0
          ? Math.min(existingRecord.bestAvgReactionMs, entry.avgReactionMs)
          : entry.avgReactionMs
        : existingRecord?.bestAvgReactionMs || 0,
    bestSessionId: isNewScoreRecord ? entry.id : existingRecord?.bestSessionId || entry.id,
    attempts: (existingRecord?.attempts || 0) + 1,
    updatedAt: Date.now(),
  };
  await putItem(STORES.PERSONAL_RECORDS, updatedRecord);

  // Update overall + per-scenario cumulative statistics
  for (const statKey of ['overall', `scenario:${entry.scenarioId}`]) {
    const prev = (await getByKey(STORES.STATISTICS, statKey)) || createEmptyStats(statKey);
    const next = {
      ...prev,
      sessions: prev.sessions + 1,
      totalDurationSec: prev.totalDurationSec + entry.durationSec,
      totalShots: prev.totalShots + entry.shotsFired,
      totalHits: prev.totalHits + entry.hits,
      totalHeadshots: prev.totalHeadshots + entry.headshots,
      totalKills: prev.totalKills + entry.kills,
      totalDamage: prev.totalDamage + entry.damage,
      totalScore: prev.totalScore + entry.score,
      updatedAt: Date.now(),
    };
    await putItem(STORES.STATISTICS, next);
  }

  return { entry, personalRecord: updatedRecord, isNewScoreRecord };
}

export async function getTrainingHistory(limit = 100) {
  const all = await getAll(STORES.TRAINING_HISTORY);
  all.sort((a, b) => b.timestamp - a.timestamp);
  return limit > 0 ? all.slice(0, limit) : all;
}

export async function clearTrainingHistory() {
  await Promise.all([
    clearStore(STORES.TRAINING_HISTORY),
    clearStore(STORES.PERSONAL_RECORDS),
    clearStore(STORES.STATISTICS),
  ]);
  await putItem(STORES.STATISTICS, createEmptyStats('overall'));
}

export async function getAllPersonalRecords() {
  return getAll(STORES.PERSONAL_RECORDS);
}

export async function getAllStatistics() {
  return getAll(STORES.STATISTICS);
}

export async function getWeaponProfiles() {
  return getAll(STORES.WEAPON_PROFILES);
}

export async function saveWeaponProfile(profile) {
  const item = { ...profile, updatedAt: Date.now() };
  await putItem(STORES.WEAPON_PROFILES, item);
  return item;
}

export async function deleteWeaponProfile(id) {
  return deleteItem(STORES.WEAPON_PROFILES, id);
}

export async function getSensitivityConfigs() {
  return getAll(STORES.SENSITIVITY_CONFIGS);
}

export async function saveSensitivityConfig(config) {
  const item = { ...config, updatedAt: Date.now() };
  await putItem(STORES.SENSITIVITY_CONFIGS, item);
  return item;
}

export async function deleteSensitivityConfig(id) {
  return deleteItem(STORES.SENSITIVITY_CONFIGS, id);
}

export async function getTrainingPresets() {
  return getAll(STORES.TRAINING_PRESETS);
}

export async function saveTrainingPreset(preset) {
  const item = { ...preset, updatedAt: Date.now() };
  await putItem(STORES.TRAINING_PRESETS, item);
  return item;
}

export async function deleteTrainingPreset(id) {
  return deleteItem(STORES.TRAINING_PRESETS, id);
}

export async function exportAllData() {
  const [
    trainingHistory,
    personalRecords,
    statistics,
    weaponProfiles,
    sensitivityConfigs,
    trainingPresets,
  ] = await Promise.all([
    getAll(STORES.TRAINING_HISTORY),
    getAll(STORES.PERSONAL_RECORDS),
    getAll(STORES.STATISTICS),
    getAll(STORES.WEAPON_PROFILES),
    getAll(STORES.SENSITIVITY_CONFIGS),
    getAll(STORES.TRAINING_PRESETS),
  ]);

  return {
    app: 'SF Aim Trainer',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    preferences: loadPrefs(),
    stores: {
      trainingHistory,
      personalRecords,
      statistics,
      weaponProfiles,
      sensitivityConfigs,
      trainingPresets,
    },
  };
}

export async function importAllData(payload, mode = 'replace') {
  if (!payload || typeof payload !== 'object' || !payload.stores) {
    throw new Error('Invalid backup file format: missing stores object.');
  }
  if (payload.app && payload.app !== 'SF Aim Trainer') {
    throw new Error('Backup file does not belong to SF Aim Trainer.');
  }

  const storeNames = Object.values(STORES);
  if (mode === 'replace') {
    for (const name of storeNames) {
      await clearStore(name);
    }
  }

  let importedCount = 0;
  for (const name of storeNames) {
    const items = payload.stores[name];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (item && typeof item === 'object') {
        await putItem(name, item);
        importedCount++;
      }
    }
  }

  if (payload.preferences && typeof payload.preferences === 'object') {
    savePrefs(payload.preferences);
  }

  // Ensure default items exist if imported backup had empty profile stores
  await initStorage();

  return { importedCount };
}
