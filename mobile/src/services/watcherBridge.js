import { NativeModules, Platform } from 'react-native';

/**
 * Thin safe wrapper around the native Kotlin ClashWatcher module (implemented in Step 3).
 * Gracefully reports `nativeAvailable: false` in Expo Go or on iOS.
 */
function getNativeModule() {
  if (Platform.OS !== 'android') return null;
  return NativeModules.ClashWatcher || null;
}

/**
 * Returns live Android permission and background service state.
 * @returns {Promise<import('../types').WatcherStatus>}
 */
export async function getWatcherStatus() {
  const mod = getNativeModule();
  if (!mod) {
    return {
      nativeAvailable: false,
      usagePermissionGranted: false,
      notificationPermissionGranted: false,
      batteryOptimizationIgnored: false,
      serviceRunning: false,
    };
  }
  return mod.getStatus();
}

/**
 * Syncs JS settings into Android SharedPreferences so the background service can read them.
 * @param {import('../types').SyncConfig} config
 * @param {import('../types').SyncSnapshot | null} snapshot
 */
export async function syncNativeConfig(config, snapshot) {
  const mod = getNativeModule();
  if (!mod || typeof mod.syncConfig !== 'function') return false;
  await mod.syncConfig(
    JSON.stringify({
      ...config,
      lastStats: snapshot ? snapshot.stats : null,
    }),
  );
  return true;
}

/**
 * Starts the Android UsageStatsManager foreground watcher service.
 */
export async function startNativeWatcher() {
  const mod = getNativeModule();
  if (!mod || typeof mod.startWatcher !== 'function') return false;
  return mod.startWatcher();
}

/**
 * Stops the Android foreground watcher service.
 */
export async function stopNativeWatcher() {
  const mod = getNativeModule();
  if (!mod || typeof mod.stopWatcher !== 'function') return false;
  return mod.stopWatcher();
}

/**
 * Opens Android Usage Access settings screen so the user can toggle Clash-In ON.
 */
export async function openUsageAccessSettings() {
  const mod = getNativeModule();
  if (!mod || typeof mod.openUsageAccessSettings !== 'function') return false;
  return mod.openUsageAccessSettings();
}

/**
 * Requests Android 13+ POST_NOTIFICATIONS runtime permission.
 */
export async function requestNotificationPermission() {
  const mod = getNativeModule();
  if (!mod || typeof mod.requestNotificationPermission !== 'function') return false;
  return mod.requestNotificationPermission();
}

/**
 * Opens Android Battery Optimization settings so OEMs don't kill the watcher.
 */
export async function openBatterySettings() {
  const mod = getNativeModule();
  if (!mod || typeof mod.openBatteryOptimizationSettings !== 'function') return false;
  return mod.openBatteryOptimizationSettings();
}
