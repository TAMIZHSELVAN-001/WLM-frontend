import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LineChart } from 'react-native-chart-kit';
import { Ionicons } from '@expo/vector-icons';
import { waterLevelAPI } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

const { width } = Dimensions.get('window');

type PeriodValue = '1d' | '1w' | '1m';
type TrendValue = 'stable' | 'rising' | 'falling';
type IconName = React.ComponentProps<typeof Ionicons>['name'];

type HistoricalEntry = {
  timestamp: string | number | Date;
  level: number;
};

type ChartData = {
  labels: string[];
  datasets: {
    data: number[];
    color?: (opacity?: number) => string;
    strokeWidth?: number;
  }[];
};

type Stats = {
  average: number;
  min: number;
  max: number;
  current: number;
  trend: TrendValue;
};

// Map our period values to what the API expects
const PERIOD_API_MAP: Record<PeriodValue, string> = {
  '1d': '24h',
  '1w': '7d',
  '1m': '30d',
};

const TANK_CAPACITY_LITRES = 1000;
const HISTORY_ARRAY_KEYS = ['data', 'history', 'logs', 'water_levels', 'results', 'items', 'readings', 'records', 'entries', 'measurements', 'rows'] as const;
const HISTORY_TIMESTAMP_KEYS = ['timestamp', 'created_at', 'createdAt', 'time', 'date', 'recorded_at', 'recordedAt', 'measured_at', 'measuredAt', 'logged_at', 'loggedAt', 'reading_time', 'readingTime', 'datetime', 'x'] as const;
const HISTORY_LEVEL_KEYS = ['level', 'water_level', 'waterLevel', 'percentage', 'percent', 'fill_percentage', 'fillPercent', 'level_percentage', 'levelPercent', 'current_level', 'currentLevel', 'value', 'reading', 'y'] as const;
const HISTORY_VOLUME_KEYS = ['volume_liters', 'volumeLiters', 'volume', 'liters', 'litres'] as const;
const HISTORY_NESTED_KEYS = ['data', 'attributes', 'reading', 'measurement', 'record', 'entry', 'payload'] as const;
const HISTORY_TIMESTAMP_ARRAY_KEYS = [...HISTORY_TIMESTAMP_KEYS, 'timestamps', 'times', 'dates', 'labels'] as const;
const HISTORY_LEVEL_ARRAY_KEYS = [...HISTORY_LEVEL_KEYS, ...HISTORY_VOLUME_KEYS, 'levels', 'values'] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const coerceLevel = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const coerceTimestamp = (value: unknown): string | number | Date | null => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }

  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  if (/^\d{10,13}$/.test(trimmed)) {
    const numeric = Number(trimmed);
    return numeric < 1_000_000_000_000 ? numeric * 1000 : numeric;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : trimmed;
};

const extractHistoryTimestamp = (source: Record<string, unknown>): string | number | Date | null => {
  for (const key of HISTORY_TIMESTAMP_KEYS) {
    const timestamp = coerceTimestamp(source[key]);
    if (timestamp !== null) return timestamp;
  }
  return null;
};

const extractHistoryLevel = (source: Record<string, unknown>): number | null => {
  for (const key of HISTORY_LEVEL_KEYS) {
    const level = coerceLevel(source[key]);
    if (level !== null) return Math.min(100, Math.max(0, level));
  }

  for (const key of HISTORY_VOLUME_KEYS) {
    const volume = coerceLevel(source[key]);
    if (volume !== null) {
      const percent = Math.round((volume / TANK_CAPACITY_LITRES) * 100);
      return Math.min(100, Math.max(0, percent));
    }
  }

  return null;
};

const normalizeTupleRecord = (value: unknown[]): HistoricalEntry | null => {
  if (value.length < 2) return null;

  const firstTimestamp = coerceTimestamp(value[0]);
  const secondTimestamp = coerceTimestamp(value[1]);
  const firstLevel = coerceLevel(value[0]);
  const secondLevel = coerceLevel(value[1]);

  if (firstTimestamp !== null && secondLevel !== null) {
    return { timestamp: firstTimestamp, level: Math.min(100, Math.max(0, secondLevel)) };
  }

  if (secondTimestamp !== null && firstLevel !== null) {
    return { timestamp: secondTimestamp, level: Math.min(100, Math.max(0, firstLevel)) };
  }

  return null;
};

const normalizeHistoricalEntry = (value: unknown, depth = 0): HistoricalEntry | null => {
  if (depth > 3 || value == null) return null;

  if (Array.isArray(value)) {
    const tupleRecord = normalizeTupleRecord(value);
    if (tupleRecord) return tupleRecord;

    for (const item of value) {
      const normalized = normalizeHistoricalEntry(item, depth + 1);
      if (normalized) return normalized;
    }

    return null;
  }

  if (!isRecord(value)) return null;

  const timestamp = extractHistoryTimestamp(value);
  const level = extractHistoryLevel(value);

  if (timestamp !== null && level !== null) {
    return { timestamp, level };
  }

  for (const key of HISTORY_NESTED_KEYS) {
    const normalized = normalizeHistoricalEntry(value[key], depth + 1);
    if (normalized) return normalized;
  }

  for (const nestedValue of Object.values(value)) {
    if (nestedValue && typeof nestedValue === 'object') {
      const normalized = normalizeHistoricalEntry(nestedValue, depth + 1);
      if (normalized) return normalized;
    }
  }

  return null;
};

const findHistoryArray = (value: unknown, depth = 0): unknown[] => {
  if (depth > 4 || value == null) return [];
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];

  for (const key of HISTORY_ARRAY_KEYS) {
    const candidate = value[key];
    if (Array.isArray(candidate)) return candidate;
  }

  for (const key of HISTORY_ARRAY_KEYS) {
    const nested = findHistoryArray(value[key], depth + 1);
    if (nested.length > 0) return nested;
  }

  for (const nestedValue of Object.values(value)) {
    const nested = findHistoryArray(nestedValue, depth + 1);
    if (nested.length > 0) return nested;
  }

  return [];
};

type ArrayFieldMatch = { key: string; values: unknown[] };

const findArrayField = (
  value: unknown,
  keys: readonly string[],
  depth = 0
): ArrayFieldMatch | null => {
  if (depth > 4 || !isRecord(value)) return null;

  for (const key of keys) {
    const candidate = value[key];
    if (Array.isArray(candidate)) {
      return { key, values: candidate };
    }
  }

  for (const key of HISTORY_NESTED_KEYS) {
    const match = findArrayField(value[key], keys, depth + 1);
    if (match) return match;
  }

  for (const nestedValue of Object.values(value)) {
    if (isRecord(nestedValue)) {
      const match = findArrayField(nestedValue, keys, depth + 1);
      if (match) return match;
    }
  }

  return null;
};

const extractColumnHistory = (value: unknown): HistoricalEntry[] => {
  const timestamps = findArrayField(value, HISTORY_TIMESTAMP_ARRAY_KEYS);
  const levels = findArrayField(value, HISTORY_LEVEL_ARRAY_KEYS);

  if (!timestamps || !levels) return [];

  const isVolumeArray = (HISTORY_VOLUME_KEYS as readonly string[]).includes(levels.key);
  const length = Math.min(timestamps.values.length, levels.values.length);
  const entries: HistoricalEntry[] = [];

  for (let i = 0; i < length; i++) {
    const timestamp = coerceTimestamp(timestamps.values[i]);
    const level = isVolumeArray
      ? (() => {
          const volume = coerceLevel(levels.values[i]);
          if (volume === null) return null;
          const percent = Math.round((volume / TANK_CAPACITY_LITRES) * 100);
          return Math.min(100, Math.max(0, percent));
        })()
      : extractHistoryLevel({ [levels.key]: levels.values[i] });

    if (timestamp !== null && level !== null) {
      entries.push({ timestamp, level });
    }
  }

  return entries;
};

const normalizeHistoricalData = (payload: unknown): HistoricalEntry[] => {
  const raw = findHistoryArray(payload);
  let entries = raw
    .map((item) => normalizeHistoricalEntry(item))
    .filter((item): item is HistoricalEntry => item !== null);

  if (entries.length === 0) {
    entries = extractColumnHistory(payload);
  }

  return entries.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
};

export default function HistoryScreen() {
  const { user, isLoading } = useAuth();
  const userId = user?.user_id ?? user?.id ?? user?.userId;

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [period, setPeriod] = useState<PeriodValue>('1d');
  const [readingCount, setReadingCount] = useState(0);
  const [chartData, setChartData] = useState<ChartData>({
    labels: [],
    datasets: [{ data: [0] }],
  });
  const [stats, setStats] = useState<Stats>({
    average: 0,
    min: 0,
    max: 0,
    current: 0,
    trend: 'stable',
  });

  // Format timestamp label based on selected period
  const formatLabel = (timestamp: string | number | Date, selectedPeriod: PeriodValue): string => {
    const date = new Date(timestamp);
    if (selectedPeriod === '1d') {
      // Per day: show hours (e.g. "02:00", "08:00")
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    if (selectedPeriod === '1w') {
      // Per week: show day name (e.g. "Mon", "Tue")
      return date.toLocaleDateString('en-US', { weekday: 'short' });
    }
    // Per month: show date (e.g. "Mar 1", "Mar 7")
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Decide max label count per period to avoid overcrowding
  const getMaxLabels = (selectedPeriod: PeriodValue): number => {
    if (selectedPeriod === '1d') return 8;   // 8 time slots across 24h
    if (selectedPeriod === '1w') return 7;   // 7 days
    return 10;                               // ~10 points across 30 days
  };

  const fetchHistoricalData = useCallback(async () => {
    if (isLoading) {
      return;
    }

    if (!userId) {
      setLoading(false);
      setErrorMessage('User ID is missing. Please login again.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setReadingCount(0);

    try {
      const apiPeriod = PERIOD_API_MAP[period];
      const response = await waterLevelAPI.getHistory(String(userId), apiPeriod);
      const payload = response?.data ?? {};
      const data = normalizeHistoricalData(payload);

      if (__DEV__) {
        console.log('[HISTORY] userId:', userId, '| apiPeriod:', apiPeriod);
        console.log('[HISTORY] payload keys:', isRecord(payload) ? Object.keys(payload).join(', ') : 'non-object');
        console.log('[HISTORY] normalized records:', data.length);
        if (data.length > 0) {
          console.log('[HISTORY] first normalized record:', JSON.stringify(data[0]));
        }
      }

      if (data.length === 0) {
        if (__DEV__) {
          console.warn('[HISTORY] No usable records found in payload:', JSON.stringify(payload).slice(0, 800));
        }
        setReadingCount(0);
        setChartData({ labels: ['No Data'], datasets: [{ data: [0] }] });
        setStats({ average: 0, min: 0, max: 0, current: 0, trend: 'stable' });
        setLoading(false);
        return;
      }

      const levels = data.map((item) => item.level);
      setReadingCount(data.length);

      // --- Stats calculation ---
      const sum = levels.reduce((a, b) => a + b, 0);
      const average = Math.round(sum / levels.length);
      const min = Math.min(...levels);
      const max = Math.max(...levels);
      const current = levels[levels.length - 1];

      const mid = Math.floor(levels.length / 2);
      const firstHalf = levels.slice(0, Math.max(mid, 1));
      const secondHalf = levels.slice(Math.max(mid, 1));
      const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const secondAvg = secondHalf.length > 0
        ? secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length
        : firstAvg;
      const trend: TrendValue =
        secondAvg > firstAvg + 5
          ? 'rising'
          : secondAvg < firstAvg - 5
            ? 'falling'
            : 'stable';

      setStats({ average, min, max, current, trend });

      // --- Chart data: thin out points so labels don't crowd ---
      const maxLabels = getMaxLabels(period);
      const step = Math.max(1, Math.ceil(data.length / maxLabels));

      const sampledData = data.filter((_, i) => i % step === 0 || i === data.length - 1);

      setChartData({
        labels: sampledData.map((item) => formatLabel(item.timestamp, period)),
        datasets: [
          {
            data: sampledData.map((item) => item.level),
            color: (opacity = 1) => `rgba(210, 180, 111, ${opacity})`,
            strokeWidth: 3,
          },
        ],
      });
    } catch (error) {
      console.error('Error fetching history:', error);
      const err = error as any;
      setErrorMessage(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          'Failed to load history data. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [isLoading, period, userId]);

  useEffect(() => {
    fetchHistoricalData();
  }, [fetchHistoricalData]);

  // Period selector config
  const periodButtons: { label: string; value: PeriodValue; icon: IconName }[] = [
    { label: 'Per Day',   value: '1d', icon: 'today-outline' },
    { label: 'Per Week',  value: '1w', icon: 'calendar-outline' },
    { label: 'Per Month', value: '1m', icon: 'calendar' },
  ];

  const getTrendIcon = (): IconName => {
    if (stats.trend === 'rising')  return 'trending-up';
    if (stats.trend === 'falling') return 'trending-down';
    return 'remove';
  };

  const getTrendColor = () => {
    if (stats.trend === 'rising')  return '#7E9E72';
    if (stats.trend === 'falling') return '#C1463D';
    return '#C08A3F';
  };

  const getPeriodLabel = () => {
    if (period === '1d') return 'Today';
    if (period === '1w') return 'This Week';
    return 'This Month';
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

      {/* ── Header ── */}
      <LinearGradient colors={['#0B1220', '#111827']} style={styles.header}>
        <Ionicons name="bar-chart" size={40} color="#F6E7C1" />
        <Text style={styles.headerTitle}>Water Level History</Text>
        <Text style={styles.headerSubtitle}>Track your tank usage over time</Text>
      </LinearGradient>

      {/* ── Period Selector ── */}
      <View style={styles.periodSelector}>
        {periodButtons.map((button) => (
          <TouchableOpacity
            key={button.value}
            style={[styles.periodButton, period === button.value && styles.periodButtonActive]}
            onPress={() => setPeriod(button.value)}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={
                period === button.value
                  ? ['#8C6428', '#C19952']
                  : ['#111827', '#1F2937']
              }
              style={styles.periodGradient}
            >
              <Ionicons
                name={button.icon}
                size={18}
                color={period === button.value ? '#1C1408' : '#B8AC8E'}
              />
              <Text
                style={[
                  styles.periodText,
                  period === button.value && styles.periodTextActive,
                ]}
              >
                {button.label}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── Loading / Error ── */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#D2B46F" />
          <Text style={styles.centerText}>Loading {getPeriodLabel()}…</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerContainer}>
          <Ionicons name="cloud-offline-outline" size={40} color="#C1463D" />
          <Text style={[styles.centerText, { color: '#C1463D', marginTop: 10 }]}>
            {errorMessage}
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchHistoricalData}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {/* ── Stats Cards ── */}
          <View style={styles.statsGrid}>
            {/* Current */}
            <View style={styles.statCard}>
              <LinearGradient colors={['#3F4E6D', '#28334D']} style={styles.statGradient}>
                <Ionicons name="water" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{stats.current}%</Text>
                <Text style={styles.statLabel}>Current</Text>
              </LinearGradient>
            </View>

            {/* Average */}
            <View style={styles.statCard}>
              <LinearGradient colors={['#6F8C61', '#4F6A45']} style={styles.statGradient}>
                <Ionicons name="analytics" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{stats.average}%</Text>
                <Text style={styles.statLabel}>Average</Text>
              </LinearGradient>
            </View>

            {/* Minimum */}
            <View style={styles.statCard}>
              <LinearGradient colors={['#8F642A', '#6A451A']} style={styles.statGradient}>
                <Ionicons name="arrow-down-circle" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{stats.min}%</Text>
                <Text style={styles.statLabel}>Minimum</Text>
              </LinearGradient>
            </View>

            {/* Maximum */}
            <View style={styles.statCard}>
              <LinearGradient colors={['#8A2E2E', '#6B1F1F']} style={styles.statGradient}>
                <Ionicons name="arrow-up-circle" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{stats.max}%</Text>
                <Text style={styles.statLabel}>Maximum</Text>
              </LinearGradient>
            </View>
          </View>

          {/* ── Trend Card ── */}
          <View style={styles.explanationCard}>
            <LinearGradient colors={['#161F30', '#0E1626']} style={styles.explanationGradient}>
              <View style={styles.rowCenter}>
                <Ionicons name="information-circle" size={22} color="#D2B46F" />
                <Text style={styles.sectionTitle}>  How These Stats Are Calculated</Text>
              </View>
              <Text style={styles.explanationLead}>
                Based on {readingCount} recorded reading{readingCount === 1 ? '' : 's'} for {getPeriodLabel().toLowerCase()}.
              </Text>
              <Text style={styles.explanationItem}>
                Average: all recorded water-level percentages in this period are added together, then divided by {readingCount || 1}.
              </Text>
              <Text style={styles.explanationItem}>
                Minimum: the lowest recorded water-level percentage in this period.
              </Text>
              <Text style={styles.explanationItem}>
                Maximum: the highest recorded water-level percentage in this period.
              </Text>
            </LinearGradient>
          </View>

          <View style={styles.trendCard}>
            <LinearGradient colors={['#1A2233', '#0F172A']} style={styles.trendGradient}>
              <View style={styles.rowCenter}>
                <Ionicons name="pulse" size={22} color="#D2B46F" />
                <Text style={styles.sectionTitle}>  Water Level Trend</Text>
              </View>
              <View style={[styles.trendBadge, { backgroundColor: getTrendColor() }]}>
                <Ionicons name={getTrendIcon()} size={26} color="#FAF3DF" />
                <Text style={styles.trendText}>
                  {stats.trend.charAt(0).toUpperCase() + stats.trend.slice(1)}
                </Text>
              </View>
              <Text style={styles.trendDescription}>
                {stats.trend === 'rising'  && 'Water level is increasing over time.'}
                {stats.trend === 'falling' && 'Water level is decreasing over time.'}
                {stats.trend === 'stable'  && 'Water level is relatively stable.'}
              </Text>
            </LinearGradient>
          </View>

          {/* ── Line Chart ── */}
          <View style={styles.chartCard}>
            <View style={styles.rowCenter}>
              <Ionicons name="trending-up" size={22} color="#D2B46F" />
              <Text style={styles.sectionTitle}>  Level Over Time – {getPeriodLabel()}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <LineChart
                data={chartData}
                width={Math.max(width - 40, chartData.labels.length * 55)}
                height={240}
                yAxisSuffix="%"
                fromZero
                bezier
                withInnerLines
                withOuterLines
                withHorizontalLines
                withVerticalLines={false}
                segments={4}
                chartConfig={{
                  backgroundColor: '#0F172A',
                  backgroundGradientFrom: '#0F172A',
                  backgroundGradientTo: '#0F172A',
                  decimalPlaces: 0,
                  color: (opacity = 1) => `rgba(212, 176, 106, ${opacity})`,
                  labelColor: (opacity = 1) => `rgba(231, 215, 174, ${opacity})`,
                  style: { borderRadius: 16 },
                  propsForDots: {
                    r: '5',
                    strokeWidth: '2',
                    stroke: '#C19952',
                    fill: '#F8EED5',
                  },
                  propsForBackgroundLines: {
                    strokeDasharray: '',
                    stroke: '#2D3748',
                    strokeWidth: 1,
                  },
                }}
                style={styles.chart}
              />
            </ScrollView>
          </View>

          {/* ── Smart Insights ── */}
          <View style={styles.insightsCard}>
            <LinearGradient colors={['#1A2233', '#0F172A']} style={styles.insightsGradient}>
              <View style={styles.rowCenter}>
                <Ionicons name="bulb" size={26} color="#D2B46F" />
                <Text style={styles.sectionTitle}>  Smart Insights</Text>
              </View>

              <View style={styles.insightsList}>
                {stats.average < 30 && (
                  <InsightItem
                    icon="alert-circle"
                    color="#FFD54F"
                    text="Average water level is low. Consider refilling more frequently."
                  />
                )}
                {stats.max - stats.min > 50 && (
                  <InsightItem
                    icon="swap-vertical"
                    color="#FFD54F"
                    text="High variation detected. Water usage pattern is irregular."
                  />
                )}
                {stats.trend === 'falling' && (
                  <InsightItem
                    icon="trending-down"
                    color="#FF8A65"
                    text="Declining trend observed. Monitor for potential leaks."
                  />
                )}
                {stats.trend === 'rising' && (
                  <InsightItem
                    icon="trending-up"
                    color="#81C784"
                    text="Water level is rising. Tank is being refilled."
                  />
                )}
                {stats.average >= 40 && stats.max - stats.min <= 30 && (
                  <InsightItem
                    icon="checkmark-circle"
                    color="#81C784"
                    text="Great! Water levels are stable and well-maintained."
                  />
                )}
                {stats.current < 20 && (
                  <InsightItem
                    icon="warning"
                    color="#FF5252"
                    text="Tank level critically low! Refill as soon as possible."
                  />
                )}
              </View>
            </LinearGradient>
          </View>
        </>
      )}

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

// ── Reusable insight row ──────────────────────────────────────────────────────
function InsightItem({
  icon,
  color,
  text,
}: {
  icon: IconName;
  color: string;
  text: string;
}) {
  return (
    <View style={styles.insightItem}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={styles.insightText}>{text}</Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05070D',
  },

  // Header
  header: {
    padding: 30,
    paddingTop: 50,
    alignItems: 'center',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#F6E7C1',
    marginTop: 10,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#C9BA98',
    marginTop: 5,
  },

  // Period selector
  periodSelector: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 10,
  },
  periodButton: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 3,
  },
  periodButtonActive: {
    elevation: 5,
  },
  periodGradient: {
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  periodText: {
    fontSize: 12,
    color: '#B8AC8E',
    fontWeight: '600',
  },
  periodTextActive: {
    color: '#1C1408',
  },

  // Loading / error
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  centerText: {
    marginTop: 12,
    color: '#C9BA98',
    fontSize: 15,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    backgroundColor: '#8C6428',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryText: {
    color: '#F6E7C1',
    fontWeight: '600',
    fontSize: 14,
  },

  // Stats grid (2 × 2)
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 4,
  },
  statCard: {
    width: (width - 52) / 2,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 4,
  },
  statGradient: {
    padding: 18,
    alignItems: 'center',
    minHeight: 120,
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#fff',
    marginVertical: 6,
  },
  statLabel: {
    fontSize: 12,
    color: '#fff',
    opacity: 0.85,
    fontWeight: '600',
    letterSpacing: 0.5,
  },

  // Shared section label
  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#F6E7C1',
    marginBottom: 2,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },

  // Explanation card
  explanationCard: {
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 3,
  },
  explanationGradient: {
    padding: 20,
  },
  explanationLead: {
    fontSize: 13,
    color: '#E1D4B6',
    lineHeight: 20,
    marginBottom: 4,
  },
  explanationItem: {
    fontSize: 13,
    color: '#F2E6CC',
    lineHeight: 20,
    marginTop: 8,
  },

  // Trend card
  trendCard: {
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 3,
  },
  trendGradient: {
    padding: 20,
    alignItems: 'center',
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 25,
    marginBottom: 10,
    gap: 8,
  },
  trendText: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FAF3DF',
  },
  trendDescription: {
    fontSize: 13,
    color: '#D9CCAC',
    textAlign: 'center',
  },

  // Chart card
  chartCard: {
    backgroundColor: '#0F172A',
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 18,
    borderRadius: 16,
    elevation: 3,
  },
  chart: {
    borderRadius: 14,
    marginTop: 6,
  },

  // Insights card
  insightsCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 4,
  },
  insightsGradient: {
    padding: 20,
  },
  insightsList: {
    gap: 10,
  },
  insightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(246, 231, 193, 0.07)',
    padding: 13,
    borderRadius: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#D2B46F',
    gap: 10,
  },
  insightText: {
    fontSize: 13,
    color: '#F2E6CC',
    flex: 1,
    lineHeight: 20,
  },
});
