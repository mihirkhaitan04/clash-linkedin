import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinkedInPreviewCard } from './components/LinkedInPreviewCard';
import { SetupChecklist } from './components/SetupChecklist';
import { checkProxyHealth, fetchPlayerStats, normalizeTagInput } from './services/api';
import { getDefaultConfig, loadConfig, loadSnapshot, saveConfig, saveSnapshot } from './services/storage';
import {
  buildLinkedInTargetUrl,
  hasStatsChanged,
  renderExperienceTemplate,
  TEMPLATE_PRESETS,
  TEMPLATE_VARIABLES,
} from './services/template';
import {
  getWatcherStatus,
  openBatterySettings,
  openUsageAccessSettings,
  requestNotificationPermission,
  startNativeWatcher,
  stopNativeWatcher,
  syncNativeConfig,
} from './services/watcherBridge';

/** @returns {'android' | 'ios' | 'unknown'} */
function getClientPlatform() {
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'ios') return 'ios';
  return 'unknown';
}

export default function App() {
  const [config, setConfig] = useState(getDefaultConfig);
  const [snapshot, setSnapshot] = useState(
    /** @type {import('./types').SyncSnapshot | null} */ (null),
  );
  const [watcherStatus, setWatcherStatus] = useState(
    /** @type {import('./types').WatcherStatus} */ ({
      nativeAvailable: false,
      usagePermissionGranted: false,
      notificationPermissionGranted: false,
      batteryOptimizationIgnored: false,
      serviceRunning: false,
    }),
  );
  const [serverMode, setServerMode] = useState('Not checked');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Enter your Clash Royale tag to begin.');

  const refreshWatcherStatus = useCallback(async () => {
    const status = await getWatcherStatus();
    setWatcherStatus(status);
  }, []);

  const runSync = useCallback(
    async ({ openLinkedIn = false, forceCopy = true, activeConfig = config, activeSnapshot = snapshot } = {}) => {
      setBusy(true);
      try {
        const cleanTag = normalizeTagInput(activeConfig.playerTag);
        const stats = await fetchPlayerStats({
          proxyUrl: activeConfig.proxyUrl,
          playerTag: cleanTag,
          platform: getClientPlatform(),
          proxyAccessKey: activeConfig.proxyAccessKey,
          fresh: true,
        });

        const previousStats = activeSnapshot ? activeSnapshot.stats : null;
        const changed = hasStatsChanged(previousStats, stats);
        const { text, delta } = renderExperienceTemplate(
          activeConfig.template,
          stats,
          previousStats,
        );

        /** @type {import('./types').SyncSnapshot} */
        const nextSnapshot = {
          stats,
          formattedText: text,
          delta,
          savedAt: new Date().toISOString(),
        };

        const updatedConfig = { ...activeConfig, playerTag: cleanTag };
        setConfig(updatedConfig);
        setSnapshot(nextSnapshot);
        await saveConfig(updatedConfig);
        await saveSnapshot(nextSnapshot);
        await syncNativeConfig(updatedConfig, nextSnapshot);

        if (forceCopy || changed) {
          await Clipboard.setStringAsync(text);
        }

        if (openLinkedIn) {
          const targetUrl = buildLinkedInTargetUrl(updatedConfig.linkedinUrl);
          await Linking.openURL(targetUrl);
          setStatusMessage('Copied formatted Experience to clipboard and opened LinkedIn!');
        } else {
          setStatusMessage(
            changed
              ? `Synced ${stats.name}: ${stats.trophies} Trophies (${delta >= 0 ? `+${delta}` : delta}). Copied to clipboard!`
              : `No change since last sync (${stats.trophies} Trophies).`,
          );
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Sync failed';
        setStatusMessage(message);
        Alert.alert('Sync Error', message);
      } finally {
        setBusy(false);
      }
    },
    [config, snapshot],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [savedConfig, savedSnapshot] = await Promise.all([loadConfig(), loadSnapshot()]);
      if (!mounted) return;
      setConfig(savedConfig);
      setSnapshot(savedSnapshot);
      await refreshWatcherStatus();

      try {
        const health = await checkProxyHealth(savedConfig.proxyUrl);
        if (mounted) {
          setServerMode(`${health.mode.toUpperCase()} (${health.database})`);
        }
      } catch {
        if (mounted) setServerMode('Offline / unreachable');
      }

      const initialUrl = await Linking.getInitialURL();
      if (initialUrl && initialUrl.includes('sync') && mounted) {
        await runSync({
          openLinkedIn: true,
          forceCopy: true,
          activeConfig: savedConfig,
          activeSnapshot: savedSnapshot,
        });
      }
    })();

    const sub = Linking.addEventListener('url', async ({ url }) => {
      if (url && url.includes('sync')) {
        const [latestConfig, latestSnapshot] = await Promise.all([loadConfig(), loadSnapshot()]);
        await runSync({
          openLinkedIn: true,
          forceCopy: true,
          activeConfig: latestConfig,
          activeSnapshot: latestSnapshot,
        });
      }
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const livePreview = useMemo(() => {
    if (!snapshot) {
      return {
        text: config.template,
        delta: 0,
      };
    }
    const previousForDelta =
      snapshot.delta !== 0
        ? { ...snapshot.stats, trophies: snapshot.stats.trophies - snapshot.delta }
        : null;
    return renderExperienceTemplate(config.template, snapshot.stats, previousForDelta);
  }, [config.template, snapshot]);

  const handleSaveSettings = async () => {
    try {
      const cleanTag = normalizeTagInput(config.playerTag);
      const updated = { ...config, playerTag: cleanTag };
      setConfig(updated);
      await saveConfig(updated);
      await syncNativeConfig(updated, snapshot);
      const health = await checkProxyHealth(updated.proxyUrl);
      setServerMode(`${health.mode.toUpperCase()} (${health.database})`);
      setStatusMessage('Settings saved and synced!');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save settings';
      setStatusMessage(message);
      Alert.alert('Settings Error', message);
    }
  };

  const handleToggleAutoWatch = async (enabled) => {
    const updated = { ...config, autoWatchEnabled: enabled };
    setConfig(updated);
    await saveConfig(updated);
    await syncNativeConfig(updated, snapshot);

    if (!watcherStatus.nativeAvailable) {
      setStatusMessage(
        enabled
          ? 'Auto-Watch saved! Build Android APK / dev client to activate the Kotlin background service.'
          : 'Auto-Watch disabled.',
      );
      return;
    }

    if (enabled) {
      await startNativeWatcher();
      setStatusMessage('Background Auto-Watch is active. You can close this app now!');
    } else {
      await stopNativeWatcher();
      setStatusMessage('Background Auto-Watch paused.');
    }
    await refreshWatcherStatus();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topHeader}>
          <View>
            <Text style={styles.appTitle}>Clash-In</Text>
            <Text style={styles.appSubtitle}>1-Tap Clash Royale → LinkedIn Experience</Text>
          </View>
          <View style={styles.pill}>
            <Text style={styles.pillText}>Server: {serverMode}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Player & Server Setup</Text>

          <Text style={styles.label}>Clash Royale Player Tag</Text>
          <TextInput
            style={styles.input}
            value={config.playerTag}
            onChangeText={(val) => setConfig((prev) => ({ ...prev, playerTag: val }))}
            placeholder="#2PP (or #DEMO123)"
            placeholderTextColor="#64748b"
            autoCapitalize="characters"
          />

          <Text style={styles.label}>Proxy Server URL</Text>
          <TextInput
            style={styles.input}
            value={config.proxyUrl}
            onChangeText={(val) => setConfig((prev) => ({ ...prev, proxyUrl: val }))}
            placeholder="https://your-clash-in-server.onrender.com"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
            keyboardType="url"
          />

          <Text style={styles.label}>LinkedIn Experience Edit URL (optional)</Text>
          <TextInput
            style={styles.input}
            value={config.linkedinUrl}
            onChangeText={(val) => setConfig((prev) => ({ ...prev, linkedinUrl: val }))}
            placeholder="https://www.linkedin.com/in/me/details/experience/"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
            keyboardType="url"
          />

          <Pressable style={styles.secondaryBtn} onPress={handleSaveSettings}>
            <Text style={styles.secondaryBtnText}>Save & Test Connection</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>2. Experience Text Template</Text>
          <View style={styles.presetRow}>
            {TEMPLATE_PRESETS.map((preset) => (
              <Pressable
                key={preset.id}
                style={styles.chip}
                onPress={() => setConfig((prev) => ({ ...prev, template: preset.template }))}
              >
                <Text style={styles.chipText}>{preset.label}</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            style={[styles.input, styles.multiline]}
            value={config.template}
            onChangeText={(val) => setConfig((prev) => ({ ...prev, template: val }))}
            multiline
          />

          <View style={styles.presetRow}>
            {TEMPLATE_VARIABLES.map((token) => (
              <Pressable
                key={token}
                style={styles.varChip}
                onPress={() =>
                  setConfig((prev) => ({ ...prev, template: `${prev.template} ${token}`.trim() }))
                }
              >
                <Text style={styles.varChipText}>{token}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <LinkedInPreviewCard
          stats={snapshot ? snapshot.stats : null}
          previewText={livePreview.text}
          delta={snapshot ? snapshot.delta : 0}
        />

        <SetupChecklist
          watcherStatus={watcherStatus}
          autoWatchEnabled={config.autoWatchEnabled}
          onToggleAutoWatch={handleToggleAutoWatch}
          onOpenUsageAccess={async () => {
            const ok = await openUsageAccessSettings();
            if (!ok) Alert.alert('Native Build Required', 'Usage Access opens in the Android APK build (Step 3).');
            await refreshWatcherStatus();
          }}
          onRequestNotifications={async () => {
            const ok = await requestNotificationPermission();
            if (!ok) Alert.alert('Native Build Required', 'Notification permission prompts in the Android APK build (Step 3).');
            await refreshWatcherStatus();
          }}
          onOpenBatterySettings={async () => {
            const ok = await openBatterySettings();
            if (!ok) Alert.alert('Native Build Required', 'Battery settings open in the Android APK build (Step 3).');
          }}
          onCopyShortcutUrl={async () => {
            await Clipboard.setStringAsync('clashconnector://sync');
            setStatusMessage('Copied clashconnector://sync for Apple Shortcuts!');
          }}
        />

        <Text style={styles.statusBanner}>{statusMessage}</Text>

        <Pressable
          style={[styles.primaryBtn, busy ? styles.disabledBtn : null]}
          disabled={busy}
          onPress={() => runSync({ openLinkedIn: true, forceCopy: true })}
        >
          {busy ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.primaryBtnText}>1-Tap Sync: Fetch, Copy & Open LinkedIn</Text>
          )}
        </Pressable>

        <Pressable
          style={styles.ghostBtn}
          disabled={busy}
          onPress={() => runSync({ openLinkedIn: false, forceCopy: true })}
        >
          <Text style={styles.ghostBtnText}>Fetch & Copy Only (Stay Here)</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b1020',
  },
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  topHeader: {
    marginBottom: 16,
    gap: 8,
  },
  appTitle: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '800',
  },
  appSubtitle: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 2,
  },
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: '#172033',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  pillText: {
    color: '#93c5fd',
    fontSize: 11,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#111827',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1f2937',
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  label: {
    color: '#cbd5e1',
    fontSize: 12,
    marginTop: 10,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#0b1020',
    color: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiline: {
    minHeight: 74,
    textAlignVertical: 'top',
    marginTop: 10,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
  },
  varChip: {
    backgroundColor: '#0b1020',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  varChipText: {
    color: '#93c5fd',
    fontSize: 11,
  },
  secondaryBtn: {
    marginTop: 14,
    backgroundColor: '#1e293b',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#93c5fd',
    fontWeight: '700',
    fontSize: 13,
  },
  statusBanner: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  primaryBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  ghostBtn: {
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  ghostBtnText: {
    color: '#cbd5e1',
    fontWeight: '600',
    fontSize: 13,
  },
});
