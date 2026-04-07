import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { checkAdminAccess, getAdminStats } from '../../src/services/adminAPI';
import { settingsAPI } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import type { AdminStats } from '../../src/types/admin';

const toNumberOrNull = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = error as { response?: { data?: { message?: string; error?: string } } };
    const message = response.response?.data?.message ?? response.response?.data?.error;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
};

export default function AdminSystemScreen() {
  const router = useRouter();
  const { isLoading: authLoading } = useAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [highThreshold, setHighThreshold] = useState('80');
  const [lowThreshold, setLowThreshold] = useState('20');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const ensureAdminAccess = useCallback(async () => {
    const isAdmin = await checkAdminAccess();
    if (!isAdmin) {
      Alert.alert('Access Denied', 'Admin privileges required');
      router.replace('/(app)');
      return false;
    }
    return true;
  }, [router]);

  const loadData = useCallback(async () => {
    try {
      const [statsResponse, settingsResponse] = await Promise.all([
        getAdminStats(),
        settingsAPI.getSettings(),
      ]);

      const settings = settingsResponse?.data?.data ?? settingsResponse?.data ?? {};
      const nextHigh =
        settings.high_threshold ??
        settings.high_alert_threshold ??
        settings.highAlertThreshold ??
        settings.alertThreshold;
      const nextLow =
        settings.low_threshold ??
        settings.low_alert_threshold ??
        settings.lowAlertThreshold;

      const parsedHigh = toNumberOrNull(nextHigh);
      const parsedLow = toNumberOrNull(nextLow);

      setStats(statsResponse?.stats ?? null);
      if (parsedHigh !== null) setHighThreshold(String(parsedHigh));
      if (parsedLow !== null) setLowThreshold(String(parsedLow));
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to load system data'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    let isMounted = true;

    const bootstrap = async () => {
      const hasAccess = await ensureAdminAccess();

      if (!hasAccess) {
        if (isMounted) {
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      if (isMounted) {
        await loadData();
      }
    };

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, [authLoading, ensureAdminAccess, loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadData();
  };

  const handleSaveThresholds = async () => {
    const high = toNumberOrNull(highThreshold);
    const low = toNumberOrNull(lowThreshold);

    if (high === null || low === null) {
      Alert.alert('Validation', 'Thresholds must be valid numbers');
      return;
    }

    if (high <= low) {
      Alert.alert('Validation', 'High threshold must be greater than low threshold');
      return;
    }

    if (high > 100 || low < 0) {
      Alert.alert('Validation', 'Use values between 0 and 100');
      return;
    }

    setSaving(true);

    try {
      await settingsAPI.saveThresholds(high, low);
      Alert.alert('Success', 'System thresholds updated successfully');
      await loadData();
    } catch (error) {
      Alert.alert('Error', getErrorMessage(error, 'Failed to save thresholds'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0d47a1" />
        <Text style={styles.loadingText}>Loading system controls...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backButton}>Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>System Controls</Text>
        <Text style={styles.subtitle}>
          Review live system statistics and adjust alert thresholds for all users.
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Live Statistics</Text>

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.users?.total ?? 0}</Text>
            <Text style={styles.statLabel}>Total Users</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.tanks?.total ?? 0}</Text>
            <Text style={styles.statLabel}>Total Tanks</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.readings_today ?? 0}</Text>
            <Text style={styles.statLabel}>Readings Today</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.critical_alerts ?? 0}</Text>
            <Text style={styles.statLabel}>Critical Alerts</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Alert Thresholds</Text>
        <Text style={styles.sectionText}>
          These values control when the app sends low-water and high-water alerts.
        </Text>

        <Text style={styles.inputLabel}>High threshold (%)</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={highThreshold}
          onChangeText={setHighThreshold}
          placeholder="80"
        />

        <Text style={styles.inputLabel}>Low threshold (%)</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={lowThreshold}
          onChangeText={setLowThreshold}
          placeholder="20"
        />

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Current Rule</Text>
          <Text style={styles.summaryText}>High alert at {highThreshold || '0'}% and low alert at {lowThreshold || '0'}%.</Text>
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={handleSaveThresholds} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save Thresholds</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Admin Shortcuts</Text>
        <View style={styles.shortcutRow}>
          <TouchableOpacity style={styles.shortcutButton} onPress={() => router.push('/(admin)/users')}>
            <Text style={styles.shortcutTitle}>Users</Text>
            <Text style={styles.shortcutText}>Manage accounts</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.shortcutButton} onPress={() => router.push('/(admin)/tanks')}>
            <Text style={styles.shortcutTitle}>Tanks</Text>
            <Text style={styles.shortcutText}>Manage tank data</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#edf3fb',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#edf3fb',
  },
  loadingText: {
    marginTop: 12,
    color: '#53657b',
    fontSize: 15,
  },
  header: {
    backgroundColor: '#08162d',
    borderRadius: 24,
    padding: 22,
    marginTop: 12,
  },
  backButton: {
    color: '#a8c3ff',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 14,
  },
  title: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: '#cfdbef',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 18,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#dce6f2',
  },
  sectionTitle: {
    color: '#132744',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 10,
  },
  sectionText: {
    color: '#69788d',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    width: '47%',
    backgroundColor: '#f6f9fc',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#dfe7f1',
  },
  statValue: {
    color: '#12325d',
    fontSize: 28,
    fontWeight: '800',
  },
  statLabel: {
    color: '#6a7990',
    fontSize: 13,
    marginTop: 8,
  },
  inputLabel: {
    color: '#17345f',
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 2,
  },
  input: {
    backgroundColor: '#f6f8fc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#dce5f0',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#132744',
    marginBottom: 12,
  },
  summaryCard: {
    backgroundColor: '#f6f9fc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#dfe7f1',
    padding: 14,
    marginTop: 4,
  },
  summaryTitle: {
    color: '#17345f',
    fontSize: 14,
    fontWeight: '800',
  },
  summaryText: {
    color: '#65748a',
    fontSize: 13,
    marginTop: 6,
    lineHeight: 18,
  },
  saveButton: {
    backgroundColor: '#0d47a1',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginTop: 16,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 15,
  },
  shortcutRow: {
    flexDirection: 'row',
    gap: 12,
  },
  shortcutButton: {
    flex: 1,
    backgroundColor: '#f6f9fc',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#dfe7f1',
    padding: 16,
  },
  shortcutTitle: {
    color: '#17345f',
    fontSize: 16,
    fontWeight: '800',
  },
  shortcutText: {
    color: '#69788d',
    fontSize: 13,
    marginTop: 6,
  },
});
