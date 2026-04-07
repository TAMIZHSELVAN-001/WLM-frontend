import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  Alert,
  Dimensions,
  Animated,
  ImageBackground,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { waterLevelAPI, settingsAPI } from '../../src/services/api';
import NotificationService from '../../src/services/notificationService';
import EmailService from '../../src/services/emailService';
import { checkAdminAccess } from '../../src/services/adminAPI';
const { width } = Dimensions.get('window');

const toNumberOrNull = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

export default function DashboardScreen() {
  const { user, logout, isLoading } = useAuth();
  const [waterLevel, setWaterLevel] = useState(0);
  const [maxLevel, setMaxLevel] = useState(100);
  const [highAlertThreshold, setHighAlertThreshold] = useState(80);
  const [lowAlertThreshold, setLowAlertThreshold] = useState(20);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(new Date());
  const [isOnline, setIsOnline] = useState(true);
  const [tankName, setTankName] = useState('Main Tank');
  
  const [isAdmin, setIsAdmin] = useState(false);
  const router = useRouter();
  const userId = user?.user_id ?? user?.id ?? user?.userId;

  useEffect(() => {
    if (isLoading || !userId) {
      setIsAdmin(false);
      return;
    }

    async function checkAdmin() {
      const adminStatus = await checkAdminAccess();
      setIsAdmin(adminStatus);
    }
    void checkAdmin();
  }, [isLoading, userId]);

  // Animation values
  const [pulseAnim] = useState(new Animated.Value(1));
  const [glowAnim] = useState(new Animated.Value(0));
  const [rippleAnim] = useState(new Animated.Value(0));
  const previousWaterLevelRef = useRef<number | null>(null);

  const applyThresholdsFromPayload = useCallback((payload: any) => {
    if (!payload || typeof payload !== 'object') return;

    const source = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const nextHighThreshold =
      source.high_threshold ??
      source.alertThreshold ??
      source.highAlertThreshold ??
      source.high_alert_threshold;
    const nextLowThreshold =
      source.low_threshold ??
      source.lowAlertThreshold ??
      source.low_alert_threshold;

    const parsedHigh = toNumberOrNull(nextHighThreshold);
    const parsedLow = toNumberOrNull(nextLowThreshold);

    if (parsedHigh !== null) {
      setHighAlertThreshold(parsedHigh);
    }
    if (parsedLow !== null) {
      setLowAlertThreshold(parsedLow);
    }
  }, []);

  const startAnimations = useCallback(() => {
    // Pulse animation for alerts
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.08,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Glow animation for water level
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 2000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Ripple animation
    Animated.loop(
      Animated.timing(rippleAnim, {
        toValue: 1,
        duration: 3000,
        useNativeDriver: true,
      })
    ).start();
  }, [glowAnim, pulseAnim, rippleAnim]);

  const setupNotifications = useCallback(async () => {
    await NotificationService.registerForPushNotifications();
  }, []);

  const maybeSendEmailAlert = useCallback(
    async (type: 'high' | 'low', level: number, threshold: number, resolvedTankName: string) => {
      const prefs = await NotificationService.getPreferences();
      if (!prefs.notificationsEnabled || !prefs.emailNotifications) {
        return;
      }

      if (!EmailService.isConfigured()) {
        return;
      }

      const rawUserEmail = user?.e_mail ?? user?.email;
      const userEmail = typeof rawUserEmail === 'string' ? rawUserEmail.trim() : '';
      if (!userEmail) {
        return;
      }

      const userName = user?.name ?? 'User';
      if (type === 'high') {
        await EmailService.sendHighWaterAlert(userEmail, userName, level, threshold, resolvedTankName);
        return;
      }

      await EmailService.sendLowWaterAlert(userEmail, userName, level, threshold, resolvedTankName);
    },
    [user]
  );

  const fetchWaterLevel = useCallback(async () => {
    if (isLoading) {
      setRefreshing(false);
      return;
    }

    if (!userId) {
      console.warn('[Dashboard] skipping water level fetch because user_id is missing');
      setIsOnline(false);
      setRefreshing(false);
      return;
    }

    try {
      const response = await waterLevelAPI.getCurrent(userId);
      const raw = response.data?.data ?? response.data;
      const nextLevel = raw.water_level ?? raw.level ?? 0;
      const nextTankName = raw.tank_name ?? raw.tankName ?? 'Main Tank';
      const previousLevel = previousWaterLevelRef.current;

      setWaterLevel(nextLevel);
      setMaxLevel(raw.capacity_liters ?? raw.maxLevel ?? 100);
      applyThresholdsFromPayload(raw);
      setTankName(nextTankName);
      setLastUpdate(new Date());
      setIsOnline(true);

      const resolvedHighThreshold =
        raw.high_threshold ??
        raw.alertThreshold ??
        raw.highAlertThreshold ??
        raw.high_alert_threshold ??
        highAlertThreshold;
      const resolvedLowThreshold =
        raw.low_threshold ??
        raw.lowAlertThreshold ??
        raw.low_alert_threshold ??
        lowAlertThreshold;

      const isFirstReading = previousLevel === null;
      const highThresholdEntered =
        nextLevel >= resolvedHighThreshold &&
        (isFirstReading || previousLevel < resolvedHighThreshold || nextLevel > previousLevel);
      const lowThresholdEntered =
        nextLevel <= resolvedLowThreshold &&
        (isFirstReading || previousLevel > resolvedLowThreshold || nextLevel < previousLevel);

      // High alert
      if (highThresholdEntered) {
        await NotificationService.sendHighWaterAlert(nextLevel, resolvedHighThreshold, nextTankName);
        await maybeSendEmailAlert('high', nextLevel, resolvedHighThreshold, nextTankName);
      }

      // Low alert
      if (lowThresholdEntered) {
        await NotificationService.sendLowWaterAlert(nextLevel, resolvedLowThreshold, nextTankName);
        await maybeSendEmailAlert('low', nextLevel, resolvedLowThreshold, nextTankName);
      }

      previousWaterLevelRef.current = nextLevel;
    } catch (error) {
      console.error('Error fetching water level:', error);
      setIsOnline(false);
    }
    setRefreshing(false);
  }, [applyThresholdsFromPayload, highAlertThreshold, isLoading, lowAlertThreshold, maybeSendEmailAlert, userId]);

  const fetchThresholdSettings = useCallback(async () => {
    if (isLoading || !userId) {
      return;
    }

    try {
      const response = await settingsAPI.getSettings();
      applyThresholdsFromPayload(response.data?.data ?? response.data);
    } catch {
      // Settings endpoint may be unavailable; dashboard still works from water-level API.
    }
  }, [applyThresholdsFromPayload, isLoading, userId]);

  useEffect(() => {
    if (isLoading || !userId) {
      return;
    }

    fetchWaterLevel();
    fetchThresholdSettings();
    setupNotifications();
    startAnimations();

    const interval = setInterval(fetchWaterLevel, 5000);
    return () => clearInterval(interval);
  }, [fetchWaterLevel, fetchThresholdSettings, isLoading, setupNotifications, startAnimations, userId]);

  useFocusEffect(
    useCallback(() => {
      if (isLoading || !userId) {
        return undefined;
      }

      fetchWaterLevel();
      fetchThresholdSettings();
      return undefined;
    }, [fetchWaterLevel, fetchThresholdSettings, isLoading, userId])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchWaterLevel();
  };

  const getStatusColor = () => {
    if (waterLevel <= lowAlertThreshold) return '#C1463D'; // Critical Low
    if (waterLevel < 40) return '#C08A3F'; // Low
    if (waterLevel < 70) return '#7E9E72'; // Normal
    if (waterLevel < highAlertThreshold) return '#9CA8C2'; // Good
    return '#C1463D'; // Too High
  };

  const getStatusText = () => {
    if (waterLevel <= lowAlertThreshold) return 'Critical Low';
    if (waterLevel < 40) return 'Low Level';
    if (waterLevel < 70) return 'Normal';
    if (waterLevel < highAlertThreshold) return 'Good Level';
    return 'Too High';
  };

  const getStatusIcon = () => {
    if (waterLevel <= lowAlertThreshold) return 'alert-circle';
    if (waterLevel < 40) return 'trending-down';
    if (waterLevel < 70) return 'checkmark-circle';
    if (waterLevel < highAlertThreshold) return 'trending-up';
    return 'alert-circle';
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', onPress: logout, style: 'destructive' },
    ]);
  };

  const isCritical = waterLevel <= lowAlertThreshold || waterLevel >= highAlertThreshold;
  const currentVolume = Math.round((maxLevel * waterLevel) / 100);

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.8],
  });

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Animated Header with Gradient */}
        <LinearGradient colors={['#0B1220', '#111827']} style={styles.header}>
          <ImageBackground
            source={{ uri: 'https://images.unsplash.com/photo-1563207153-f403bf289096?w=500' }}
            style={styles.headerBackground}
            imageStyle={{ opacity: 0.1 }}
          >
            <View style={styles.headerContent}>
              <View style={styles.headerTop}>
                <View>
                  <Text style={styles.welcomeText}>Welcome back,</Text>
                  <Text style={styles.userName}>{user?.name || 'User'}</Text>
                </View>
                <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
                  <Ionicons name="log-out-outline" size={24} color="#F5E6C3" />
                </TouchableOpacity>
              </View>

              <View style={styles.statusBadge}>
                <Animated.View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: isOnline ? '#6F8C61' : '#B84A42',
                      transform: [{ scale: pulseAnim }],
                    },
                  ]}
                />
                <Text style={styles.statusText}>{isOnline ? 'Connected' : 'Disconnected'}</Text>
                <View style={styles.dividerVertical} />
                <Ionicons name="time-outline" size={14} color="#D3C19B" />
                <Text style={styles.updateTime}>{lastUpdate.toLocaleTimeString()}</Text>
              </View>
            </View>
          </ImageBackground>
        </LinearGradient>

        {/* Critical Alert Banner */}
        {isCritical && (
          <Animated.View style={[styles.alertBanner, { transform: [{ scale: pulseAnim }] }]}>
            <LinearGradient
              colors={
                waterLevel <= lowAlertThreshold
                  ? ['#8A2E2E', '#6B1F1F']
                  : ['#8F642A', '#6A451A']
              }
              style={styles.alertGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Ionicons name="warning" size={28} color="#FAF3DF" />
              <View style={styles.alertTextContainer}>
                <Text style={styles.alertTitle}>
                  {waterLevel <= lowAlertThreshold
                    ? 'Critical Low Water Level'
                    : 'High Water Level Alert'}
                </Text>
                <Text style={styles.alertMessage}>
                  {waterLevel <= lowAlertThreshold
                    ? `Water at ${waterLevel}% - Refill needed! (Below ${lowAlertThreshold}%)`
                    : `Water at ${waterLevel}% - Stop filling! (Above ${highAlertThreshold}%)`}
                </Text>
              </View>
            </LinearGradient>
          </Animated.View>
        )}

        {/* Tank Name Card */}
        <View style={styles.tankNameCard}>
          <LinearGradient colors={['#1A2233', '#0F172A']} style={styles.tankNameGradient}>
            <Ionicons name="water" size={24} color="#E3C57B" />
            <Text style={styles.tankNameText}>{tankName}</Text>
            <View style={styles.capacityBadge}>
              <Text style={styles.capacityText}>{maxLevel}L</Text>
            </View>
          </LinearGradient>
        </View>

        {/* Realistic Water Tank Display */}
        <View style={styles.tankCard}>
          <Text style={styles.cardTitle}>Current Water Level</Text>

          <View style={styles.tankDisplay}>
            {/* Realistic Tank Container with Shadow */}
            <View style={styles.tankShadow}>
              <View style={styles.realisticTank}>
                {/* Tank Body - Cylindrical appearance */}
                <LinearGradient
                  colors={['#6E88AA', '#4A6E96', '#35567D']}
                  style={styles.tankBody}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {/* Tank Top Cap */}
                  <View style={styles.tankTop}>
                    <LinearGradient
                      colors={['#4D709B', '#37587D']}
                      style={styles.tankTopGradient}
                    />
                  </View>

                  {/* Measurement Lines */}
                  {[100, 75, 50, 25].map((mark) => (
                    <View key={mark} style={[styles.measurementLine, { top: `${100 - mark}%` }]}>
                      <View style={styles.measurementTick} />
                      <Text style={styles.measurementLabel}>{mark}%</Text>
                    </View>
                  ))}

                  {/* High Threshold Indicator */}
                  <View
                    style={[
                      styles.thresholdIndicator,
                      styles.highThreshold,
                      { bottom: `${highAlertThreshold}%` },
                    ]}
                  >
                    <View style={styles.thresholdLine} />
                    <View style={styles.thresholdLabel}>
                      <Ionicons name="arrow-up" size={12} color="#F8EED5" />
                      <Text style={styles.thresholdText}>High {highAlertThreshold}%</Text>
                    </View>
                  </View>

                  {/* Low Threshold Indicator */}
                  <View
                    style={[
                      styles.thresholdIndicator,
                      styles.lowThreshold,
                      { bottom: `${lowAlertThreshold}%` },
                    ]}
                  >
                    <View style={styles.thresholdLine} />
                    <View style={styles.thresholdLabel}>
                      <Ionicons name="arrow-down" size={12} color="#F8EED5" />
                      <Text style={styles.thresholdText}>Low {lowAlertThreshold}%</Text>
                    </View>
                  </View>

                  {/* Water Fill with Realistic Effect */}
                  <Animated.View
                    style={[
                      styles.waterFill,
                      {
                        height: `${waterLevel}%`,
                        opacity: glowOpacity,
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={[getStatusColor(), getStatusColor() + 'CC', getStatusColor() + '99']}
                      style={styles.waterGradient}
                    >
                      {/* Animated Ripples on Water Surface */}
                      <Animated.View
                        style={[
                          styles.ripple,
                          {
                            opacity: rippleAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.6, 0],
                            }),
                            transform: [
                              {
                                scale: rippleAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [1, 1.5],
                                }),
                              },
                            ],
                          },
                        ]}
                      />
                    </LinearGradient>
                  </Animated.View>

                  {/* Tank Bottom */}
                  <View style={styles.tankBottom}>
                    <LinearGradient
                      colors={['#37587D', '#27435F']}
                      style={styles.tankBottomGradient}
                    />
                  </View>
                </LinearGradient>
              </View>
            </View>

            {/* Digital Display Panel */}
            <View style={styles.digitalPanel}>
              <LinearGradient colors={['#111827', '#1F2937']} style={styles.panelGradient}>
                <View style={styles.digitalDisplay}>
                  <Text style={[styles.digitalLevel, { color: getStatusColor() }]}>
                    {waterLevel}%
                  </Text>
                  <View style={styles.displayDivider} />
                  <Text style={styles.digitalVolume}>{currentVolume}L</Text>
                </View>

                <View style={styles.statusContainer}>
                  <Ionicons name={getStatusIcon()} size={24} color={getStatusColor()} />
                  <Text style={[styles.statusTextLarge, { color: getStatusColor() }]}>
                    {getStatusText()}
                  </Text>
                </View>
              </LinearGradient>
            </View>
          </View>
        </View>

        {/* Enhanced Stats Grid */}
        <View style={styles.statsContainer}>
          <View style={styles.statsRow}>
            {/* Max Capacity */}
            <TouchableOpacity style={styles.statCard} activeOpacity={0.8}>
              <LinearGradient
                colors={['#3F4E6D', '#28334D']}
                style={styles.statGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="apps" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{maxLevel}L</Text>
                <Text style={styles.statLabel}>Max Capacity</Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Current Volume */}
            <TouchableOpacity style={styles.statCard} activeOpacity={0.8}>
              <LinearGradient
                colors={['#6F8C61', '#4F6A45']}
                style={styles.statGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="water" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{currentVolume}L</Text>
                <Text style={styles.statLabel}>Current</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          <View style={styles.statsRow}>
            {/* High Alert */}
            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.8}
              onPress={() => router.push('/(app)/settings')}
            >
              <LinearGradient
                colors={['#8F642A', '#6A451A']}
                style={styles.statGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="arrow-up-circle" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{highAlertThreshold}%</Text>
                <Text style={styles.statLabel}>High Alert</Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Low Alert */}
            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.8}
              onPress={() => router.push('/(app)/settings')}
            >
              <LinearGradient
                colors={['#8A2E2E', '#6B1F1F']}
                style={styles.statGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="arrow-down-circle" size={28} color="#F5E6C3" />
                <Text style={styles.statValue}>{lowAlertThreshold}%</Text>
                <Text style={styles.statLabel}>Low Alert</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
        {isAdmin && (
          <TouchableOpacity
            style={styles.adminButton}
            onPress={() => router.push('/(admin)')}
          >
            <Text style={styles.adminButtonText}>Admin Panel</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05070D',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  header: {
    paddingTop: 50,
    paddingBottom: 25,
    borderBottomLeftRadius: 35,
    borderBottomRightRadius: 35,
    overflow: 'hidden',
  },
  headerBackground: {
    paddingHorizontal: 20,
  },
  headerContent: {
    paddingTop: 10,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  welcomeText: {
    fontSize: 14,
    color: '#C9BA98',
    letterSpacing: 0.5,
  },
  userName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FAF3DF',
    fontFamily: 'serif',
    marginTop: 4,
  },
  logoutButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(246, 231, 193, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(246, 231, 193, 0.24)',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(246, 231, 193, 0.08)',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 25,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(246, 231, 193, 0.24)',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FAF3DF',
  },
  dividerVertical: {
    width: 1,
    height: 14,
    backgroundColor: 'rgba(246, 231, 193, 0.2)',
    marginHorizontal: 10,
  },
  updateTime: {
    fontSize: 12,
    color: '#CDBB95',
    marginLeft: 5,
  },
  alertBanner: {
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  alertGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
  },
  alertTextContainer: {
    marginLeft: 15,
    flex: 1,
  },
  alertTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FAF3DF',
    marginBottom: 5,
  },
  alertMessage: {
    fontSize: 13,
    color: '#F0E2C3',
    opacity: 0.95,
    lineHeight: 18,
  },
  tankNameCard: {
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tankNameGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  tankNameText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#F6E7C1',
    fontFamily: 'serif',
    marginLeft: 12,
    flex: 1,
  },
  capacityBadge: {
    backgroundColor: 'rgba(246, 231, 193, 0.18)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  capacityText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#F6E7C1',
  },
  tankCard: {
    backgroundColor: '#0F172A',
    marginHorizontal: 20,
    marginTop: 20,
    padding: 25,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#F6E7C1',
    fontFamily: 'serif',
    marginBottom: 25,
    textAlign: 'center',
  },
  tankDisplay: {
    alignItems: 'center',
  },
  tankShadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  realisticTank: {
    width: width * 0.65,
    height: 380,
    position: 'relative',
  },
  tankBody: {
    flex: 1,
    borderRadius: 15,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 3,
    borderColor: '#36516F',
  },
  tankTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 25,
    zIndex: 10,
  },
  tankTopGradient: {
    flex: 1,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  tankBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 20,
    zIndex: 1,
  },
  tankBottomGradient: {
    flex: 1,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  measurementLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 5,
  },
  measurementTick: {
    width: 15,
    height: 1,
    backgroundColor: '#F8EED5',
    opacity: 0.3,
  },
  measurementLabel: {
    fontSize: 10,
    color: '#F8EED5',
    marginLeft: 5,
    opacity: 0.5,
    fontWeight: '600',
  },
  thresholdIndicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 15,
    flexDirection: 'row',
    alignItems: 'center',
  },
  thresholdLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#F8EED5',
  },
  thresholdLabel: {
    position: 'absolute',
    right: -8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#F8EED5',
  },
  highThreshold: {},
  lowThreshold: {},
  thresholdText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#F8EED5',
    marginLeft: 3,
  },
  waterFill: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    overflow: 'hidden',
  },
  waterGradient: {
    flex: 1,
    position: 'relative',
  },
  ripple: {
    position: 'absolute',
    top: 0,
    left: '25%',
    right: '25%',
    height: 20,
    backgroundColor: '#F8EED5',
    borderRadius: 50,
  },
  digitalPanel: {
    marginTop: 25,
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  panelGradient: {
    padding: 20,
  },
  digitalDisplay: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  digitalLevel: {
    fontSize: 48,
    fontWeight: 'bold',
    fontFamily: 'monospace',
  },
  displayDivider: {
    width: 2,
    height: 40,
    backgroundColor: '#5A647C',
    marginHorizontal: 20,
  },
  digitalVolume: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#C9BA98',
    fontFamily: 'monospace',
  },
  statusContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusTextLarge: {
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  statsContainer: {
    paddingHorizontal: 20,
    marginTop: 20,
  },
  statsRow: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  statCard: {
    flex: 1,
    marginHorizontal: 5,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  statGradient: {
    padding: 20,
    alignItems: 'center',
    minHeight: 120,
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#fff',
    marginVertical: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#fff',
    opacity: 0.9,
    textAlign: 'center',
    fontWeight: '600',
  },
  actionButtons: {
    paddingHorizontal: 20,
    marginTop: 25,
  },
  primaryButton: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    shadowColor: '#8F642A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  secondaryButton: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#8C6428',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonGradient: {
    flexDirection: 'row',
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#1C1408',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  secondaryButtonText: {
    color: '#E3C57B',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  adminButton: {
  backgroundColor: '#f44336',
  padding: 16,
  borderRadius: 8,
  margin: 16,
  alignItems: 'center',
  },
  adminButtonText: {
  color: '#fff',
  fontSize: 16,
  fontWeight: 'bold',
  },
});


