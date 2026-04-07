import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { checkAdminAccess, getAdminStats } from '../../src/services/adminAPI';
import { useAuth } from '../../src/context/AuthContext';
import type { AdminStats } from '../../src/types/admin';

export default function AdminDashboard() {
  const router = useRouter();
  const { isLoading: authLoading } = useAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const ensureAdminAccess = useCallback(async () => {
    const isAdmin = await checkAdminAccess();
    if (!isAdmin) {
      Alert.alert('Access Denied', 'Admin privileges required');
      router.replace('/(app)');
      return false;
    }
    return true;
  }, [router]);

  const loadStats = useCallback(async () => {
    try {
      const response = await getAdminStats();
      setStats(response?.stats ?? null);
    } catch {
      Alert.alert('Error', 'Failed to load admin statistics');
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
        await loadStats();
      }
    };

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, [authLoading, ensureAdminAccess, loadStats]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadStats();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0d47a1" />
        <Text style={styles.loadingText}>Loading admin control panel...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Admin Control Center</Text>
        <Text style={styles.heroTitle}>Manage users, tanks, and system controls in one place.</Text>
        <Text style={styles.heroText}>
          Use this dashboard to maintain accounts, oversee tank assignments, and tune alert behavior for the whole app.
        </Text>
      </View>

      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: '#0d47a1' }]}>
          <Text style={styles.statValue}>{stats?.users?.active ?? 0}</Text>
          <Text style={styles.statLabel}>Active Users</Text>
          <Text style={styles.statMeta}>{stats?.users?.total ?? 0} total accounts</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: '#1565c0' }]}>
          <Text style={styles.statValue}>{stats?.tanks?.active ?? 0}</Text>
          <Text style={styles.statLabel}>Active Tanks</Text>
          <Text style={styles.statMeta}>{stats?.tanks?.total ?? 0} connected tanks</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: '#1b7f8e' }]}>
          <Text style={styles.statValue}>{stats?.readings_today ?? 0}</Text>
          <Text style={styles.statLabel}>Readings Today</Text>
          <Text style={styles.statMeta}>Fresh telemetry snapshots</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: '#c1453d' }]}>
          <Text style={styles.statValue}>{stats?.critical_alerts ?? 0}</Text>
          <Text style={styles.statLabel}>Critical Alerts</Text>
          <Text style={styles.statMeta}>Issues needing attention</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Management</Text>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(admin)/users')}>
          <View style={styles.menuCopy}>
            <Text style={styles.menuTitle}>User Management</Text>
            <Text style={styles.menuDescription}>Create, edit, delete, and promote user accounts.</Text>
          </View>
          <Text style={styles.menuArrow}>&gt;</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(admin)/tanks')}>
          <View style={styles.menuCopy}>
            <Text style={styles.menuTitle}>Tank Management</Text>
            <Text style={styles.menuDescription}>Modify tank records, ownership, and active status.</Text>
          </View>
          <Text style={styles.menuArrow}>&gt;</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(admin)/add-tank')}>
          <View style={styles.menuCopy}>
            <Text style={styles.menuTitle}>Add Tank</Text>
            <Text style={styles.menuDescription}>Create a new tank and assign it to any user.</Text>
          </View>
          <Text style={styles.menuArrow}>&gt;</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(admin)/system')}>
          <View style={styles.menuCopy}>
            <Text style={styles.menuTitle}>System Controls</Text>
            <Text style={styles.menuDescription}>Review live statistics and update alert thresholds.</Text>
          </View>
          <Text style={styles.menuArrow}>&gt;</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>

        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionTile} onPress={() => router.push('/(admin)/users')}>
            <Text style={styles.actionTitle}>Users</Text>
            <Text style={styles.actionText}>Open account controls</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionTile} onPress={() => router.push('/(admin)/tanks')}>
            <Text style={styles.actionTitle}>Tanks</Text>
            <Text style={styles.actionText}>Manage tank inventory</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionTile} onPress={() => router.push('/(admin)/system')}>
            <Text style={styles.actionTitle}>System</Text>
            <Text style={styles.actionText}>Update thresholds</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionTile} onPress={() => router.push('/(app)')}>
            <Text style={styles.actionTitle}>App</Text>
            <Text style={styles.actionText}>Return to user dashboard</Text>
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
    paddingBottom: 30,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#edf3fb',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 15,
    color: '#4f6077',
  },
  hero: {
    backgroundColor: '#08162d',
    borderRadius: 24,
    padding: 22,
    marginTop: 12,
  },
  eyebrow: {
    color: '#a9c6ff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  heroTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 33,
  },
  heroText: {
    color: '#cfdbef',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
  },
  statCard: {
    width: '47%',
    borderRadius: 20,
    padding: 16,
  },
  statValue: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '800',
  },
  statLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  statMeta: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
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
    marginBottom: 12,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderTopWidth: 1,
    borderTopColor: '#eef2f8',
  },
  menuCopy: {
    flex: 1,
    paddingRight: 12,
  },
  menuTitle: {
    color: '#12243f',
    fontSize: 16,
    fontWeight: '800',
  },
  menuDescription: {
    color: '#69788d',
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  menuArrow: {
    color: '#7c8ca4',
    fontSize: 28,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  actionTile: {
    width: '47%',
    backgroundColor: '#f6f9fc',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#dfe7f1',
  },
  actionTitle: {
    color: '#17345f',
    fontSize: 16,
    fontWeight: '800',
  },
  actionText: {
    color: '#69788d',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
});
