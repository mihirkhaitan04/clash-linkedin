import React from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

/**
 * Guided one-time setup checklist for Android Background Watcher and iOS Apple Shortcuts.
 * @param {Object} props
 * @param {import('../types').WatcherStatus} props.watcherStatus
 * @param {boolean} props.autoWatchEnabled
 * @param {(enabled: boolean) => void} props.onToggleAutoWatch
 * @param {() => void} props.onOpenUsageAccess
 * @param {() => void} props.onRequestNotifications
 * @param {() => void} props.onOpenBatterySettings
 * @param {() => void} props.onCopyShortcutUrl
 */
export function SetupChecklist({
  watcherStatus,
  autoWatchEnabled,
  onToggleAutoWatch,
  onOpenUsageAccess,
  onRequestNotifications,
  onOpenBatterySettings,
  onCopyShortcutUrl,
}) {
  if (Platform.OS === 'ios') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>iOS Zero-Extra-App Automation</Text>
        <Text style={styles.subtitle}>
          Link Apple&apos;s built-in Shortcuts app once so Clash-In syncs automatically when you close
          Clash Royale:
        </Text>
        <Text style={styles.step}>1. Open Shortcuts → Automation → + → App</Text>
        <Text style={styles.step}>2. Pick Clash Royale → Is Closed → Run Immediately</Text>
        <Text style={styles.step}>3. Action: Open URL → clashconnector://sync</Text>
        <Pressable style={styles.actionBtn} onPress={onCopyShortcutUrl}>
          <Text style={styles.actionBtnText}>Copy clashconnector://sync</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Android Auto-Watch (Set Once)</Text>
          <Text style={styles.subtitle}>
            {watcherStatus.nativeAvailable
              ? 'Native Kotlin watcher ready. Grant permissions once and never reopen this app.'
              : 'Running in JS preview mode (Expo Go). Native Kotlin auto-watch activates in APK / dev builds.'}
          </Text>
        </View>
        <Switch value={autoWatchEnabled} onValueChange={onToggleAutoWatch} />
      </View>

      <View style={styles.row}>
        <Text style={styles.rowText}>
          1. Usage Access (detects Clash Royale exit):{' '}
          <Text style={watcherStatus.usagePermissionGranted ? styles.ok : styles.pending}>
            {watcherStatus.usagePermissionGranted ? 'Granted' : 'Needed'}
          </Text>
        </Text>
        <Pressable style={styles.smallBtn} onPress={onOpenUsageAccess}>
          <Text style={styles.smallBtnText}>Open</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <Text style={styles.rowText}>
          2. Notifications (1-Tap clipboard trigger):{' '}
          <Text style={watcherStatus.notificationPermissionGranted ? styles.ok : styles.pending}>
            {watcherStatus.notificationPermissionGranted ? 'Allowed' : 'Needed'}
          </Text>
        </Text>
        <Pressable style={styles.smallBtn} onPress={onRequestNotifications}>
          <Text style={styles.smallBtnText}>Allow</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <Text style={styles.rowText}>
          3. Battery Unrestricted (recommended on Xiaomi/Samsung):{' '}
          <Text style={watcherStatus.batteryOptimizationIgnored ? styles.ok : styles.pending}>
            {watcherStatus.batteryOptimizationIgnored ? 'OK' : 'Check'}
          </Text>
        </Text>
        <Pressable style={styles.smallBtn} onPress={onOpenBatterySettings}>
          <Text style={styles.smallBtnText}>Check</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#111827',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1f2937',
    padding: 16,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  title: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  step: {
    color: '#e2e8f0',
    fontSize: 13,
    marginTop: 8,
  },
  actionBtn: {
    marginTop: 12,
    backgroundColor: '#1d4ed8',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    marginTop: 10,
    gap: 10,
  },
  rowText: {
    color: '#cbd5e1',
    fontSize: 12,
    flex: 1,
  },
  ok: {
    color: '#4ade80',
    fontWeight: '700',
  },
  pending: {
    color: '#fbbf24',
    fontWeight: '700',
  },
  smallBtn: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnText: {
    color: '#93c5fd',
    fontWeight: '700',
    fontSize: 12,
  },
});
