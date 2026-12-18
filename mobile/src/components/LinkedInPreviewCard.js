import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDelta } from '../services/template';

/**
 * Mimics how the synced Clash Royale role looks inside LinkedIn's Experience section.
 * @param {Object} props
 * @param {import('../types').PlayerStats | null} props.stats
 * @param {string} props.previewText
 * @param {number} props.delta
 */
export function LinkedInPreviewCard({ stats, previewText, delta }) {
  const deltaText = formatDelta(delta);
  const deltaColor = delta > 0 ? '#4ade80' : delta < 0 ? '#f87171' : '#94a3b8';

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.sectionLabel}>LINKEDIN EXPERIENCE PREVIEW</Text>
        {stats && stats.isDemo ? <Text style={styles.demoBadge}>DEMO DATA</Text> : null}
      </View>

      <View style={styles.roleRow}>
        <View style={styles.logoBox}>
          <Text style={styles.logoText}>CR</Text>
        </View>
        <View style={styles.roleInfo}>
          <Text style={styles.roleTitle}>
            {stats ? `${stats.clanRole} • Clash Royale` : 'Clash Royale Strategist'}
          </Text>
          <Text style={styles.companyName}>
            {stats ? `${stats.clan} (${stats.tag})` : 'Your Clan • #TAG'}
          </Text>
          <Text style={styles.metaLine}>
            {stats ? `${stats.trophies.toLocaleString('en-US')} Trophies • ${stats.rank}` : 'Fetch stats to preview'}
          </Text>
        </View>
      </View>

      <View style={styles.descriptionBox}>
        <Text style={styles.descriptionText}>{previewText}</Text>
      </View>

      {stats ? (
        <View style={styles.statsBar}>
          <Text style={styles.statChip}>
            Last Δ: <Text style={{ color: deltaColor, fontWeight: '700' }}>{deltaText}</Text>
          </Text>
          <Text style={styles.statChip}>Best: {stats.bestTrophies.toLocaleString('en-US')}</Text>
          <Text style={styles.statChip}>Player: {stats.name}</Text>
        </View>
      ) : null}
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
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionLabel: {
    color: '#93c5fd',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  demoBadge: {
    backgroundColor: '#312e81',
    color: '#c7d2fe',
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  logoBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#1d4ed8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  logoText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16,
  },
  roleInfo: {
    flex: 1,
  },
  roleTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
  },
  companyName: {
    color: '#cbd5e1',
    fontSize: 13,
    marginTop: 2,
  },
  metaLine: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  descriptionBox: {
    backgroundColor: '#0b1020',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
  },
  descriptionText: {
    color: '#e2e8f0',
    fontSize: 13,
    lineHeight: 19,
  },
  statsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  statChip: {
    color: '#94a3b8',
    fontSize: 12,
  },
});
