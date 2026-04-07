import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { settingsAPI } from '../../src/services/api';
import NotificationService from '../../src/services/notificationService';

const toNumberOrNull = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

export default function SettingsScreen() {
  const [highAlertThreshold, setHighAlertThreshold] = useState(80);
  const [lowAlertThreshold, setLowAlertThreshold] = useState(20);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(false);
  const [pushNotifications, setPushNotifications] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saveAnim] = useState(new Animated.Value(0));

  const applyNotificationState = (prefs: {
    notificationsEnabled: boolean;
    pushNotifications: boolean;
    emailNotifications: boolean;
    soundEnabled: boolean;
    vibrationEnabled: boolean;
  }) => {
    setNotificationsEnabled(prefs.notificationsEnabled);
    setPushNotifications(prefs.pushNotifications);
    setEmailNotifications(prefs.emailNotifications);
    setSoundEnabled(prefs.soundEnabled);
    setVibrationEnabled(prefs.vibrationEnabled);
  };

  const saveNotificationPreference = async (patch: Partial<{
    notificationsEnabled: boolean;
    pushNotifications: boolean;
    emailNotifications: boolean;
    soundEnabled: boolean;
    vibrationEnabled: boolean;
  }>) => {
    try {
      const next = await NotificationService.savePreferences(patch);
      applyNotificationState(next);
    } catch (error) {
      console.error('Error saving notification preferences:', error);
      Alert.alert('Error', 'Unable to save notification preferences');
    }
  };

  const loadSettings = useCallback(async () => {
    try {
      const response = await settingsAPI.getSettings();
      const data = response?.data?.data ?? response?.data ?? {};

      const nextHigh =
        data.high_threshold ??
        data.highAlertThreshold ??
        data.alertThreshold;
      const nextLow =
        data.low_threshold ??
        data.lowAlertThreshold;

      const parsedHigh = toNumberOrNull(nextHigh);
      const parsedLow = toNumberOrNull(nextLow);

      if (parsedHigh !== null) {
        setHighAlertThreshold(parsedHigh);
      }
      if (parsedLow !== null) {
        setLowAlertThreshold(parsedLow);
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }

    const notificationPrefs = await NotificationService.getPreferences();
    applyNotificationState(notificationPrefs);
    await NotificationService.setupNotificationChannels(notificationPrefs);
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings])
  );

  const handleSaveThresholds = async () => {
    // Validation
    if (highAlertThreshold <= lowAlertThreshold) {
      Alert.alert('Error', 'High threshold must be greater than low threshold');
      return;
    }

    if (highAlertThreshold - lowAlertThreshold < 10) {
      Alert.alert('Warning', 'Consider keeping at least 10% gap between thresholds for better alerts');
    }

    setLoading(true);
    
    // Animate save button
    Animated.sequence([
      Animated.timing(saveAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(saveAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();

    try {
      await settingsAPI.saveThresholds(highAlertThreshold, lowAlertThreshold);

      Alert.alert('Success', 'Alert thresholds updated successfully', [
        { text: 'OK', style: 'default' }
      ]);
    } catch (error) {
      const err = error as any;
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Failed to update thresholds';
      Alert.alert('Error', message);
    }
    setLoading(false);
  };

  const resetToDefaults = () => {
    Alert.alert(
      'Reset Settings',
      'Are you sure you want to reset all settings to default values?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          onPress: () => {
            setHighAlertThreshold(80);
            setLowAlertThreshold(20);
            void NotificationService.resetPreferences().then(applyNotificationState);
            Alert.alert('Success', 'Settings reset to defaults');
          },
          style: 'destructive',
        },
      ]
    );
  };

  const saveScale = saveAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.95],
  });

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <LinearGradient colors={['#0B1220', '#111827']} style={styles.header}>
        <Ionicons name="settings" size={45} color="#F6E7C1" />
        <Text style={styles.headerTitle}>Settings & Configuration</Text>
        <Text style={styles.headerSubtitle}>Customize your monitoring experience</Text>
      </LinearGradient>

      {/* Alert Thresholds Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <LinearGradient
            colors={['#8C6428', '#C19952']}
            style={styles.sectionIconContainer}
          >
            <Ionicons name="notifications" size={24} color="#1C1408" />
          </LinearGradient>
          <Text style={styles.sectionTitle}>Alert Thresholds</Text>
        </View>

        <View style={styles.card}>
          {/* High Threshold */}
          <View style={styles.thresholdSection}>
            <View style={styles.thresholdHeader}>
              <View style={styles.thresholdTitleRow}>
                <Ionicons name="arrow-up-circle" size={28} color="#C08A3F" />
                <View style={styles.thresholdTitleContainer}>
                  <Text style={styles.thresholdTitle}>High Water Level Alert</Text>
                  <Text style={styles.thresholdSubtitle}>Prevent overflow</Text>
                </View>
              </View>
              <View style={styles.thresholdValueBadge}>
                <Text style={styles.thresholdValue}>{highAlertThreshold}%</Text>
              </View>
            </View>

            <View style={styles.sliderContainer}>
              <Slider
                style={styles.slider}
                minimumValue={50}
                maximumValue={100}
                step={1}
                value={highAlertThreshold}
                onValueChange={setHighAlertThreshold}
                minimumTrackTintColor="#C08A3F"
                maximumTrackTintColor="#3A2F21"
                thumbTintColor="#C08A3F"
              />
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderLabel}>50%</Text>
                <Text style={styles.sliderLabel}>100%</Text>
              </View>
            </View>

            <View style={styles.previewContainer}>
              <Text style={styles.previewLabel}>Preview:</Text>
              <View style={styles.previewBar}>
                <View style={styles.previewFill} />
                <View
                  style={[
                    styles.previewIndicator,
                    styles.highIndicator,
                    { left: `${highAlertThreshold}%` },
                  ]}
                >
                  <View style={styles.indicatorLine} />
                  <View style={styles.indicatorDot} />
                </View>
              </View>
              <Text style={styles.previewText}>
                Alert triggers when level reaches {highAlertThreshold}%
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Low Threshold */}
          <View style={styles.thresholdSection}>
            <View style={styles.thresholdHeader}>
              <View style={styles.thresholdTitleRow}>
                <Ionicons name="arrow-down-circle" size={28} color="#C1463D" />
                <View style={styles.thresholdTitleContainer}>
                  <Text style={styles.thresholdTitle}>Low Water Level Alert</Text>
                  <Text style={styles.thresholdSubtitle}>Time to refill</Text>
                </View>
              </View>
              <View style={[styles.thresholdValueBadge, { backgroundColor: 'rgba(193, 70, 61, 0.16)' }]}>
                <Text style={[styles.thresholdValue, { color: '#C1463D' }]}>
                  {lowAlertThreshold}%
                </Text>
              </View>
            </View>

            <View style={styles.sliderContainer}>
              <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={50}
                step={1}
                value={lowAlertThreshold}
                onValueChange={setLowAlertThreshold}
                minimumTrackTintColor="#C1463D"
                maximumTrackTintColor="#3A2F21"
                thumbTintColor="#C1463D"
              />
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderLabel}>0%</Text>
                <Text style={styles.sliderLabel}>50%</Text>
              </View>
            </View>

            <View style={styles.previewContainer}>
              <Text style={styles.previewLabel}>Preview:</Text>
              <View style={styles.previewBar}>
                <View style={styles.previewFill} />
                <View
                  style={[
                    styles.previewIndicator,
                    styles.lowIndicator,
                    { left: `${lowAlertThreshold}%` },
                  ]}
                >
                  <View style={styles.indicatorLine} />
                  <View style={styles.indicatorDot} />
                </View>
              </View>
              <Text style={styles.previewText}>
                Alert triggers when level drops to {lowAlertThreshold}%
              </Text>
            </View>
          </View>

          {/* Save Button */}
          <Animated.View style={{ transform: [{ scale: saveScale }] }}>
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSaveThresholds}
              disabled={loading}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={['#8C6428', '#C19952']}
                style={styles.saveButtonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="save" size={22} color="#1C1408" />
                <Text style={styles.saveButtonText}>
                  {loading ? 'Saving...' : 'Save Thresholds'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>

      {/* Notification Preferences */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <LinearGradient
            colors={['#8F642A', '#6A451A']}
            style={styles.sectionIconContainer}
          >
            <Ionicons name="notifications-outline" size={24} color="#F6E7C1" />
          </LinearGradient>
          <Text style={styles.sectionTitle}>Notification Preferences</Text>
        </View>

        <View style={styles.card}>
          {/* Master Toggle */}
          <View style={styles.switchRow}>
            <View style={styles.switchLeft}>
              <View style={styles.switchIconContainer}>
                <Ionicons name="notifications" size={24} color="#D2B46F" />
              </View>
              <View style={styles.switchTextContainer}>
                <Text style={styles.switchTitle}>All Notifications</Text>
                <Text style={styles.switchSubtitle}>Master control for all alerts</Text>
              </View>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={(value) => {
                void saveNotificationPreference({ notificationsEnabled: value });
              }}
              trackColor={{ false: '#4B5563', true: '#7E9E72' }}
              thumbColor={notificationsEnabled ? '#6F8C61' : '#9CA3AF'}
              ios_backgroundColor="#4B5563"
            />
          </View>

          <View style={styles.divider} />

          {/* Push Notifications */}
          <View style={[styles.switchRow, !notificationsEnabled && styles.disabledRow]}>
            <View style={styles.switchLeft}>
              <View style={styles.switchIconContainer}>
                <Ionicons
                  name="phone-portrait"
                  size={22}
                  color={notificationsEnabled ? '#D2B46F' : '#6B7280'}
                />
              </View>
              <View style={styles.switchTextContainer}>
                <Text style={[styles.switchTitle, !notificationsEnabled && styles.disabledText]}>
                  Push Notifications
                </Text>
                <Text style={styles.switchSubtitle}>Instant alerts on your device</Text>
              </View>
            </View>
            <Switch
              value={pushNotifications}
              onValueChange={(value) => {
                void saveNotificationPreference({ pushNotifications: value });
              }}
              disabled={!notificationsEnabled}
              trackColor={{ false: '#4B5563', true: '#7E9E72' }}
              thumbColor={pushNotifications ? '#6F8C61' : '#9CA3AF'}
              ios_backgroundColor="#4B5563"
            />
          </View>

          <View style={styles.divider} />

          {/* Email Notifications */}
          <View style={[styles.switchRow, !notificationsEnabled && styles.disabledRow]}>
            <View style={styles.switchLeft}>
              <View style={styles.switchIconContainer}>
                <Ionicons
                  name="mail"
                  size={22}
                  color={notificationsEnabled ? '#D2B46F' : '#6B7280'}
                />
              </View>
              <View style={styles.switchTextContainer}>
                <Text style={[styles.switchTitle, !notificationsEnabled && styles.disabledText]}>
                  Email Notifications
                </Text>
                <Text style={styles.switchSubtitle}>Receive alerts via email</Text>
              </View>
            </View>
            <Switch
              value={emailNotifications}
              onValueChange={(value) => {
                void saveNotificationPreference({ emailNotifications: value });
              }}
              disabled={!notificationsEnabled}
              trackColor={{ false: '#4B5563', true: '#7E9E72' }}
              thumbColor={emailNotifications ? '#6F8C61' : '#9CA3AF'}
              ios_backgroundColor="#4B5563"
            />
          </View>

          <View style={styles.divider} />

          {/* Sound */}
          <View style={[styles.switchRow, !notificationsEnabled && styles.disabledRow]}>
            <View style={styles.switchLeft}>
              <View style={styles.switchIconContainer}>
                <Ionicons
                  name="volume-high"
                  size={22}
                  color={notificationsEnabled ? '#D2B46F' : '#6B7280'}
                />
              </View>
              <View style={styles.switchTextContainer}>
                <Text style={[styles.switchTitle, !notificationsEnabled && styles.disabledText]}>
                  Sound
                </Text>
                <Text style={styles.switchSubtitle}>Play sound with alerts</Text>
              </View>
            </View>
            <Switch
              value={soundEnabled}
              onValueChange={(value) => {
                void saveNotificationPreference({ soundEnabled: value });
              }}
              disabled={!notificationsEnabled}
              trackColor={{ false: '#4B5563', true: '#7E9E72' }}
              thumbColor={soundEnabled ? '#6F8C61' : '#9CA3AF'}
              ios_backgroundColor="#4B5563"
            />
          </View>

          <View style={styles.divider} />

          {/* Vibration */}
          <View style={[styles.switchRow, !notificationsEnabled && styles.disabledRow]}>
            <View style={styles.switchLeft}>
              <View style={styles.switchIconContainer}>
                <Ionicons
                  name="phone-portrait-outline"
                  size={22}
                  color={notificationsEnabled ? '#D2B46F' : '#6B7280'}
                />
              </View>
              <View style={styles.switchTextContainer}>
                <Text style={[styles.switchTitle, !notificationsEnabled && styles.disabledText]}>
                  Vibration
                </Text>
                <Text style={styles.switchSubtitle}>Vibrate on alerts</Text>
              </View>
            </View>
            <Switch
              value={vibrationEnabled}
              onValueChange={(value) => {
                void saveNotificationPreference({ vibrationEnabled: value });
              }}
              disabled={!notificationsEnabled}
              trackColor={{ false: '#4B5563', true: '#7E9E72' }}
              thumbColor={vibrationEnabled ? '#6F8C61' : '#9CA3AF'}
              ios_backgroundColor="#4B5563"
            />
          </View>
        </View>
      </View>

      {/* Info Cards */}
      <View style={styles.section}>
        <View style={styles.infoCardsContainer}>
          <View style={styles.infoCard}>
            <LinearGradient
              colors={['#8F642A', '#6A451A']}
              style={styles.infoGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Ionicons name="information-circle" size={28} color="#F6E7C1" />
              <Text style={styles.infoText}>
                High threshold prevents overflow by alerting when tank is almost full
              </Text>
            </LinearGradient>
          </View>

          <View style={styles.infoCard}>
            <LinearGradient
              colors={['#8A2E2E', '#6B1F1F']}
              style={styles.infoGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Ionicons name="warning" size={28} color="#F6E7C1" />
              <Text style={styles.infoText}>
                Low threshold ensures timely refills and prevents running dry
              </Text>
            </LinearGradient>
          </View>
        </View>
      </View>

      {/* About Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <LinearGradient
            colors={['#3F4E6D', '#28334D']}
            style={styles.sectionIconContainer}
          >
            <Ionicons name="information-circle-outline" size={24} color="#F6E7C1" />
          </LinearGradient>
          <Text style={styles.sectionTitle}>About</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>App Version</Text>
            <Text style={styles.aboutValue}>1.0.0</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Build Number</Text>
            <Text style={styles.aboutValue}>2025.01</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Last Updated</Text>
            <Text style={styles.aboutValue}>January 2025</Text>
          </View>
        </View>
      </View>

      {/* Reset Button */}
      <TouchableOpacity style={styles.resetButton} onPress={resetToDefaults} activeOpacity={0.7}>
        <LinearGradient
          colors={['#1A2233', '#0F172A']}
          style={styles.resetGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Ionicons name="refresh" size={22} color="#C1463D" />
          <Text style={styles.resetText}>Reset to Defaults</Text>
        </LinearGradient>
      </TouchableOpacity>

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05070D',
  },
  header: {
    padding: 35,
    paddingTop: 55,
    alignItems: 'center',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#F6E7C1',
    fontFamily: 'serif',
    marginTop: 12,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#C9BA98',
    marginTop: 6,
  },
  section: {
    marginTop: 25,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#F6E7C1',
    fontFamily: 'serif',
  },
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 18,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  thresholdSection: {
    marginBottom: 25,
  },
  thresholdHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  thresholdTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  thresholdTitleContainer: {
    marginLeft: 12,
    flex: 1,
  },
  thresholdTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#F6E7C1',
  },
  thresholdSubtitle: {
    fontSize: 13,
    color: '#C9BA98',
    marginTop: 2,
  },
  thresholdValueBadge: {
    backgroundColor: 'rgba(192, 138, 63, 0.2)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    minWidth: 65,
    alignItems: 'center',
  },
  thresholdValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#D2B46F',
  },
  sliderContainer: {
    marginBottom: 15,
  },
  slider: {
    width: '100%',
    height: 40,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
  },
  sliderLabel: {
    fontSize: 12,
    color: '#B8AC8E',
    fontWeight: '600',
  },
  previewContainer: {
    backgroundColor: '#111827',
    padding: 15,
    borderRadius: 12,
  },
  previewLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#D2B46F',
    marginBottom: 10,
  },
  previewBar: {
    height: 10,
    backgroundColor: '#2D3748',
    borderRadius: 5,
    position: 'relative',
    marginBottom: 10,
  },
  previewFill: {
    height: '100%',
    backgroundColor: '#374151',
    borderRadius: 5,
  },
  previewIndicator: {
    position: 'absolute',
    top: -8,
    width: 3,
    height: 26,
  },
  highIndicator: {},
  lowIndicator: {},
  indicatorLine: {
    width: 3,
    height: 26,
    backgroundColor: '#D2B46F',
    borderRadius: 2,
  },
  indicatorDot: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 10,
    height: 10,
    backgroundColor: '#D2B46F',
    borderRadius: 5,
    marginLeft: -5,
    marginTop: -5,
    borderWidth: 2,
    borderColor: '#0F172A',
  },
  previewText: {
    fontSize: 12,
    color: '#B8AC8E',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F2937',
    marginVertical: 18,
  },
  saveButton: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 10,
    shadowColor: '#8C6428',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  saveButtonGradient: {
    flexDirection: 'row',
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: '#1C1408',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  switchLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 15,
  },
  switchIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1F2937',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  switchTextContainer: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F5E6C3',
  },
  switchSubtitle: {
    fontSize: 13,
    color: '#B8AC8E',
    marginTop: 2,
  },
  disabledRow: {
    opacity: 0.5,
  },
  disabledText: {
    color: '#6B7280',
  },
  infoCardsContainer: {
    gap: 12,
  },
  infoCard: {
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  infoGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
  },
  infoText: {
    fontSize: 14,
    color: '#F6E7C1',
    marginLeft: 14,
    flex: 1,
    lineHeight: 20,
  },
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  aboutLabel: {
    fontSize: 15,
    color: '#B8AC8E',
  },
  aboutValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#F5E6C3',
  },
  resetButton: {
    marginHorizontal: 20,
    marginTop: 25,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#8A2E2E',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  resetGradient: {
    flexDirection: 'row',
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    color: '#C1463D',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
});

