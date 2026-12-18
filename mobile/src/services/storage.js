import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { DEFAULT_LINKEDIN_EXPERIENCE_URL, TEMPLATE_PRESETS } from './template';

const CONFIG_STORAGE_KEY = '@clash_in/sync_config_v1';
const SNAPSHOT_STORAGE_KEY = '@clash_in/last_snapshot_v1';

/**
 * Returns default configuration for first-time app launch.
 * @returns {import('../types').SyncConfig}
 */
export function getDefaultConfig() {
  const extra = (Constants.expoConfig && Constants.expoConfig.extra) || {};
  return {
    playerTag: '#DEMO123',
    proxyUrl: extra.defaultProxyUrl || 'http://10.0.2.2:3001',
    proxyAccessKey: '',
    linkedinUrl: DEFAULT_LINKEDIN_EXPERIENCE_URL,
    template: TEMPLATE_PRESETS[0].template,
    autoWatchEnabled: false,
    cooldownSeconds: 20,
    onlyNotifyOnChange: true,
  };
}

/**
 * Loads saved user configuration merged with safe defaults.
 * @returns {Promise<import('../types').SyncConfig>}
 */
export async function loadConfig() {
  const defaults = getDefaultConfig();
  const raw = await AsyncStorage.getItem(CONFIG_STORAGE_KEY);
  if (!raw) return defaults;

  try {
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

/**
 * Persists user configuration locally.
 * @param {import('../types').SyncConfig} config
 */
export async function saveConfig(config) {
  await AsyncStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

/**
 * Loads the last synced player stats snapshot.
 * @returns {Promise<import('../types').SyncSnapshot | null>}
 */
export async function loadSnapshot() {
  const raw = await AsyncStorage.getItem(SNAPSHOT_STORAGE_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Persists the latest player stats snapshot.
 * @param {import('../types').SyncSnapshot} snapshot
 */
export async function saveSnapshot(snapshot) {
  await AsyncStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
}
