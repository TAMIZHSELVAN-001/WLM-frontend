import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform, Alert, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const isExpoGo = Constants.appOwnership === 'expo';
const NOTIFICATION_PREFS_KEY = 'notificationPreferences';

const DEFAULT_NOTIFICATION_PREFERENCES = {
  notificationsEnabled: true,
  pushNotifications: true,
  emailNotifications: false,
  soundEnabled: true,
  vibrationEnabled: true,
};

const normalizePreferences = (value = {}) => {
  const next = { ...DEFAULT_NOTIFICATION_PREFERENCES };

  for (const key of Object.keys(DEFAULT_NOTIFICATION_PREFERENCES)) {
    if (typeof value?.[key] === 'boolean') {
      next[key] = value[key];
    }
  }

  return next;
};

class NotificationService {
  constructor() {
    this.notificationListeners = [];
    this.lastAlertTimestamps = {
      high: 0,
      low: 0,
    };
    // Minimum time between same type of alert (5 minutes)
    this.alertCooldown = 5 * 60 * 1000;
    this.notifications = null;
  }

  async getPreferences() {
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY);
      if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
      return normalizePreferences(JSON.parse(raw));
    } catch (error) {
      console.log('Failed to load notification preferences:', error);
      return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    }
  }

  async savePreferences(partialPreferences = {}) {
    const current = await this.getPreferences();
    const next = normalizePreferences({ ...current, ...partialPreferences });
    await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(next));
    await this.setupNotificationChannels(next);
    return next;
  }

  async resetPreferences() {
    await AsyncStorage.removeItem(NOTIFICATION_PREFS_KEY);
    const next = { ...DEFAULT_NOTIFICATION_PREFERENCES };
    await this.setupNotificationChannels(next);
    return next;
  }

  /** Local high/low water alerts (this device). Not gated on pushNotifications. */
  async isLocalWaterAlertsEnabled() {
    const prefs = await this.getPreferences();
    return prefs.notificationsEnabled;
  }

  /** When true, app may register for Expo push token (remote alerts later). */
  async isRemotePushRegistrationEnabled() {
    const prefs = await this.getPreferences();
    return prefs.notificationsEnabled && prefs.pushNotifications;
  }

  /** @deprecated Use isLocalWaterAlertsEnabled or isRemotePushRegistrationEnabled */
  async isPushAlertsEnabled() {
    const prefs = await this.getPreferences();
    return prefs.notificationsEnabled && prefs.pushNotifications;
  }

  async getNotifications() {
    if (this.notifications) return this.notifications;

    if (Platform.OS === 'web' || isExpoGo) {
      return null;
    }

    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => {
        const prefs = await this.getPreferences();
        const show = prefs.notificationsEnabled;
        // Android (expo-notifications): native builder gates vibration on the same flag as sound.
        // Use OR so "sound off, vibration on" still allows channel/content vibration.
        const playSoundFlag =
          Platform.OS === 'android'
            ? prefs.soundEnabled || prefs.vibrationEnabled
            : prefs.soundEnabled;
        return {
          shouldShowBanner: show,
          shouldShowList: show,
          shouldPlaySound: show && playSoundFlag,
          shouldSetBadge: true,
        };
      },
    });

    this.notifications = Notifications;
    return this.notifications;
  }

  // Initialize notifications
  async initialize() {
    if (Platform.OS === 'web') {
      console.log('Notifications not supported on web');
      return false;
    }

    if (isExpoGo) {
      if (__DEV__) {
        console.log('[Notifications] Skipped in Expo Go. Use a development build for push notifications.');
      }
      return false;
    }

    try {
      const token = await this.registerForPushNotifications();
      return !!token;
    } catch (error) {
      console.error('Notification initialization error:', error);
      return false;
    }
  }

  // Request permissions, configure channels, and optionally obtain Expo push token
  async registerForPushNotifications() {
    if (Platform.OS === 'web' || isExpoGo) {
      return null;
    }

    const Notifications = await this.getNotifications();
    if (!Notifications) return null;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Please enable notifications to receive water level alerts on this device.',
        [{ text: 'OK' }]
      );
      return null;
    }

    let token;
    if (Device.isDevice) {
      const prefs = await this.getPreferences();
      if (prefs.pushNotifications) {
        try {
          token = (await Notifications.getExpoPushTokenAsync()).data;
          console.log('Push token:', token);
        } catch (error) {
          console.log('Error getting push token (local alerts still work):', error);
        }
      }
    } else if (__DEV__) {
      console.log(
        '[Notifications] Simulator: local notification permission granted; Expo push token is only requested on a physical device.'
      );
    }

    await this.setupNotificationChannels();
    return token || 'local-notifications-enabled';
  }

  // Setup notification channels (Android)
  resolveChannelId(alertType, preferences) {
    const soundTag = preferences.soundEnabled ? 'sound' : 'silent';
    const vibrateTag = preferences.vibrationEnabled ? 'vibe' : 'novibe';
    return `${alertType}-${soundTag}-${vibrateTag}`;
  }

  async setupNotificationChannels(preferencesOverride = null) {
    const Notifications = await this.getNotifications();
    if (!Notifications) return;
    const preferences = normalizePreferences(preferencesOverride || (await this.getPreferences()));

    if (Platform.OS === 'android') {
      const criticalChannelId = this.resolveChannelId('critical', preferences);
      const warningChannelId = this.resolveChannelId('warning', preferences);

      // Android channels are effectively immutable after creation.
      // Use preference-derived channel IDs so sound/vibration changes take effect immediately.
      await Notifications.setNotificationChannelAsync(criticalChannelId, {
        name: 'Critical Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: preferences.vibrationEnabled ? [0, 250, 250, 250] : [0],
        lightColor: '#E53935',
        sound: preferences.soundEnabled ? 'default' : null,
        enableVibrate: preferences.vibrationEnabled,
        showBadge: true,
      });

      await Notifications.setNotificationChannelAsync(warningChannelId, {
        name: 'Warning Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: preferences.vibrationEnabled ? [0, 150, 150, 150] : [0],
        lightColor: '#FB8C00',
        sound: preferences.soundEnabled ? 'default' : null,
        enableVibrate: preferences.vibrationEnabled,
        showBadge: true,
      });

      console.log('Notification channels created');
    }
  }

  // Check if we should send alert (cooldown logic)
  shouldSendAlert(alertType) {
    const now = Date.now();
    const lastAlert = this.lastAlertTimestamps[alertType];

    if (now - lastAlert < this.alertCooldown) {
      console.log(`Alert cooldown active for ${alertType}`);
      return false;
    }

    this.lastAlertTimestamps[alertType] = now;
    return true;
  }

  // Send critical low water level alert
  async sendLowWaterAlert(waterLevel, threshold, tankName = 'Main Tank') {
    if (!(await this.isLocalWaterAlertsEnabled())) {
      return;
    }

    if (!this.shouldSendAlert('low')) {
      return;
    }

    const preferences = await this.getPreferences();
    if (preferences.vibrationEnabled) {
      Vibration.vibrate([0, 200, 120, 220]);
    }

    await this.scheduleNotification({
      title: 'Critical Low Water Level!',
      body: `${tankName}: ${waterLevel}% (Below ${threshold}%) - Refill needed immediately!`,
      data: {
        type: 'low_water',
        level: waterLevel,
        threshold: threshold,
        tankName: tankName,
        timestamp: Date.now(),
      },
      channelId: this.resolveChannelId('critical', preferences),
      priority: 'max',
      sound: preferences.soundEnabled,
      vibratePattern: [0, 200, 120, 220],
    });

    if (isExpoGo) {
      Alert.alert('Critical Low Water Level!', `${tankName}: ${waterLevel}% (Below ${threshold}%)`);
    }
  }

  // Send high water level alert
  async sendHighWaterAlert(waterLevel, threshold, tankName = 'Main Tank') {
    if (!(await this.isLocalWaterAlertsEnabled())) {
      return;
    }

    if (!this.shouldSendAlert('high')) {
      return;
    }

    const preferences = await this.getPreferences();
    if (preferences.vibrationEnabled) {
      Vibration.vibrate([0, 140, 80, 140]);
    }

    await this.scheduleNotification({
      title: 'High Water Level Alert',
      body: `${tankName}: ${waterLevel}% (Above ${threshold}%) - Stop filling!`,
      data: {
        type: 'high_water',
        level: waterLevel,
        threshold: threshold,
        tankName: tankName,
        timestamp: Date.now(),
      },
      channelId: this.resolveChannelId('warning', preferences),
      priority: 'high',
      sound: preferences.soundEnabled,
      vibratePattern: [0, 140, 80, 140],
    });

    if (isExpoGo) {
      Alert.alert('High Water Level Alert', `${tankName}: ${waterLevel}% (Above ${threshold}%)`);
    }
  }

  /** Fire a one-off local notification to verify sound, vibration, and channels (dev build / standalone). */
  async sendTestLocalNotification() {
    if (!(await this.isLocalWaterAlertsEnabled())) {
      return { ok: false, reason: 'disabled' };
    }

    const preferences = await this.getPreferences();
    if (preferences.vibrationEnabled) {
      Vibration.vibrate([0, 140, 80, 140]);
    }

    const id = await this.scheduleNotification({
      title: 'Test alert',
      body: 'Water level notifications are working on this device.',
      data: { type: 'test_notification' },
      channelId: this.resolveChannelId('warning', preferences),
      priority: 'high',
      sound: preferences.soundEnabled,
      vibratePattern: [0, 140, 80, 140],
    });

    if (isExpoGo) {
      Alert.alert(
        'Test alert',
        'Expo Go cannot show system notifications. Use a development build to hear sounds and see banner alerts.'
      );
      return { ok: true, reason: 'expo_go' };
    }

    return { ok: !!id, reason: id ? 'scheduled' : 'failed' };
  }

  // Schedule a notification
  async scheduleNotification(config) {
    const Notifications = await this.getNotifications();
    if (!Notifications) return null;
    const prefs = await this.getPreferences();

    if (!prefs.notificationsEnabled) {
      return null;
    }

    try {
      const soundOn = prefs.soundEnabled && config.sound !== false;
      const content = {
        title: config.title,
        body: config.body,
        data: config.data || {},
        sound: soundOn,
        priority: config.priority || 'default',
        ...(Platform.OS === 'android' && config.channelId
          ? { channelId: config.channelId }
          : {}),
      };
      // Omit vibrate when disabled so Android content does not request vibration (see expo ArgumentsNotificationContentBuilder).
      if (Platform.OS === 'android' && prefs.vibrationEnabled) {
        content.vibrate = config.vibratePattern || [0, 250, 250, 250];
      }

      const notificationId = await Notifications.scheduleNotificationAsync({
        content,
        trigger: config.trigger || null, // null = immediate
      });

      console.log('Notification scheduled:', notificationId);
      return notificationId;
    } catch (error) {
      console.error('Notification error:', error);
      return null;
    }
  }

  // Add notification received listener
  async addNotificationListener(callback) {
    const Notifications = await this.getNotifications();
    if (!Notifications) return null;

    const subscription = Notifications.addNotificationReceivedListener(callback);
    this.notificationListeners.push(subscription);
    return subscription;
  }

  // Add notification response listener (when user taps notification)
  async addNotificationResponseListener(callback) {
    const Notifications = await this.getNotifications();
    if (!Notifications) return null;

    const subscription = Notifications.addNotificationResponseReceivedListener(callback);
    this.notificationListeners.push(subscription);
    return subscription;
  }

  // Remove all listeners
  removeAllListeners() {
    this.notificationListeners.forEach((subscription) => {
      subscription.remove();
    });
    this.notificationListeners = [];
  }

  // Get notification permissions status
  async getPermissionsStatus() {
    if (Platform.OS === 'web' || isExpoGo) {
      return { granted: false, canAskAgain: false };
    }

    const Notifications = await this.getNotifications();
    if (!Notifications) {
      return { granted: false, canAskAgain: false };
    }

    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return {
      granted: status === 'granted',
      canAskAgain,
    };
  }
}

export default new NotificationService();
