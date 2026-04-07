import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const sanitizeBaseUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  return url.trim().replace(/\/+$/, '');
};

const extractHostFromUri = (uri) => {
  if (!uri || typeof uri !== 'string') return null;

  const trimmed = uri.trim();
  if (!trimmed) return null;

  const normalized = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;

  try {
    const parsed = new URL(normalized);
    return parsed.hostname || null;
  } catch {
    const withoutProtocol = trimmed.replace(/^[a-z]+:\/\//i, '');
    const [host] = withoutProtocol.split(/[/:]/);
    return host || null;
  }
};

const extractExpoHost = () => {
  const hostCandidates = [
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
    Constants.experienceUrl,
    Constants.linkingUri,
  ];

  for (const candidate of hostCandidates) {
    const host = extractHostFromUri(candidate);
    if (host) return host;
  }

  return null;
};

const resolveApiUrls = () => {
  const urls = [];
  const envUrl = sanitizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);
  const expoHost = extractExpoHost();

  // In Expo development, the Metro host is usually the same machine as the local API.
  // Prefer it over a stale .env LAN IP so requests do not fail once before retrying.
  if (__DEV__ && expoHost) {
    urls.push(`http://${expoHost}:3000`);
  }

  if (envUrl) {
    urls.push(envUrl);
  }

  if (!__DEV__ && expoHost) {
    urls.push(`http://${expoHost}:3000`);
  }

  if (Platform.OS === 'android') {
    urls.push('http://10.0.2.2:3000');
  }

  urls.push('http://localhost:3000');

  return Array.from(new Set(urls.map(sanitizeBaseUrl).filter(Boolean)));
};

const API_URLS = resolveApiUrls();
const API_URL = API_URLS[0];
let ACTIVE_API_URL = API_URL;
const API_KEY = (process.env.EXPO_PUBLIC_API_KEY || '').trim();

if (__DEV__) {
  console.log(`[API] Base URL candidates: ${API_URLS.join(', ')}`);
}

const getStoredUserId = async () => {
  try {
    const raw = await AsyncStorage.getItem('userData');
    if (!raw) {
      console.log('[API] No userData in storage');
      return undefined;
    }
    const parsed = JSON.parse(raw);
    const userId = parsed?.user_id ?? parsed?.id ?? parsed?.userId;
    console.log('[API] Retrieved user_id from storage:', userId);
    return userId;
  } catch (error) {
    console.log('[API] Error reading user data:', error);
    return undefined;
  }
};

const api = axios.create({
  baseURL: ACTIVE_API_URL,
  timeout: 15000, // Increased timeout to allow slower connections
  headers: {
    'Content-Type': 'application/json',
  },
});

// Helper to add delay between retries (exponential backoff)
const delayRetry = (retryCount) => {
  const baseDelay = 500; // 500ms base delay
  const delay = baseDelay * Math.pow(2, Math.min(retryCount, 3)); // Max 4s delay
  return new Promise(resolve => setTimeout(resolve, delay));
};

const getRetryBaseUrl = (tried = []) => {
  for (const candidate of API_URLS) {
    if (!tried.includes(candidate)) {
      return candidate;
    }
  }
  return null;
};

// Request Interceptor
api.interceptors.request.use(
  async (config) => {
    const token = await AsyncStorage.getItem('userToken');

    // Ensure headers exist
    config.headers = config.headers || {};
    config.baseURL = sanitizeBaseUrl(config.baseURL) || ACTIVE_API_URL || API_URL;

    if (API_KEY) {
      config.headers['x-api-key'] = API_KEY;
      config.headers['api-key'] = API_KEY;
    }

    // Auth Token handling
    if (token && !token.startsWith('user_')) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (__DEV__) {
      console.log(`[API] ${config.method?.toUpperCase()} -> ${config.baseURL}${config.url}`);
      if (config.data) {
        console.log('[API] Request data:', config.data);
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor
api.interceptors.response.use(
  (response) => {
    const successfulBaseUrl = sanitizeBaseUrl(response?.config?.baseURL);
    if (successfulBaseUrl) {
      ACTIVE_API_URL = successfulBaseUrl;
    }
    return response;
  },
  async (error) => {
    const status = error?.response?.status;
    const expectedStatuses = error?.config?.__expectedStatuses;
    const isExpectedStatus =
      Array.isArray(expectedStatuses) &&
      typeof status === 'number' &&
      expectedStatuses.includes(status);

    if (__DEV__) {
      if (!isExpectedStatus) {
        console.log('[API] ERROR', status || 'NETWORK_ERROR', error.config?.url);
      }
    }

    const cfg = error?.config;
    const MAX_RETRIES = API_URLS.length - 1; // Maximum number of alternate hosts to try

    // Retry with alternate API hosts for network errors (no HTTP response)
    if (!error.response && cfg) {
      const tried = cfg.__triedBaseUrls || [];
      const retryCount = cfg.__retryCount || 0;

      // Only retry if we haven't exceeded the maximum and there are more hosts to try
      if (retryCount < MAX_RETRIES) {
        const currentBaseUrl = sanitizeBaseUrl(cfg.baseURL || ACTIVE_API_URL || API_URL);
        const nextBaseUrl = getRetryBaseUrl([...tried, currentBaseUrl]);

        if (nextBaseUrl) {
          if (__DEV__) {
            console.log(`[API] Retrying via alternate host: ${nextBaseUrl} (attempt ${retryCount + 1}/${MAX_RETRIES})`);
          }

          await delayRetry(retryCount);

          return api.request({
            ...cfg,
            baseURL: nextBaseUrl,
            __triedBaseUrls: [...tried, currentBaseUrl],
            __retryCount: retryCount + 1,
          });
        }
      }

      // All retries exhausted
      if (__DEV__) {
        const tried = cfg.__triedBaseUrls || [];
        const currentBaseUrl = sanitizeBaseUrl(cfg.baseURL || ACTIVE_API_URL || API_URL);
        const allTried = [...tried, currentBaseUrl];
        console.log(`[API] All hosts exhausted (${allTried.length} attempted). Failed to reach any of: ${allTried.join(', ')}`);
      }
    }

    // Auto-logout on 401 Unauthorized
    if (error.response?.status === 401) {
      await AsyncStorage.multiRemove(['userToken', 'userData']);
    }
    return Promise.reject(error);
  }
);

// --- API Methods ---

export const authAPI = {
  login: async (email, password) => {
    console.log('[Auth API] Attempting login with email:', email);
    console.log('[Auth API] Password provided:', !!password);
    
    const attempts = [
      () => {
        const payload = { e_mail: email, password };
        console.log('[Auth API] Attempt 1: POST /users/login with payload:', payload);
        return api.post('/users/login', payload);
      },
      () => {
        const payload = { email, password };
        console.log('[Auth API] Attempt 2: POST /users/login with payload:', payload);
        return api.post('/users/login', payload);
      },
      () => {
        const payload = { e_mail: email, password };
        console.log('[Auth API] Attempt 3: POST /auth/login with payload:', payload);
        return api.post('/auth/login', payload);
      },
      () => {
        const payload = { email, password };
        console.log('[Auth API] Attempt 4: POST /auth/login with payload:', payload);
        return api.post('/auth/login', payload);
      },
      () => {
        const payload = { e_mail: email, password };
        console.log('[Auth API] Attempt 5: POST /admin/login with payload:', payload);
        return api.post('/admin/login', payload);
      },
      () => {
        const payload = { email, password };
        console.log('[Auth API] Attempt 6: POST /admin/login with payload:', payload);
        return api.post('/admin/login', payload);
      },
    ];

    let lastError;
    for (let i = 0; i < attempts.length; i++) {
      try {
        console.log(`[Auth API] Trying attempt ${i + 1}...`);
        const result = await attempts[i]();
        console.log('[Auth API] Login successful:', result.data);
        return result;
      } catch (error) {
        lastError = error;
        console.log(`[Auth API] Attempt ${i + 1} failed:`, error.response?.status, error.response?.data?.message);
        const status = error?.response?.status;
        if (status && status < 500 && status !== 404 && status !== 422) {
          console.log(`[Auth API] Non-retryable error (${status}), throwing`);
          throw error;
        }
      }
    }
    console.log('[Auth API] All attempts exhausted');
    throw lastError;
  },
  register: async (name, mobile_no, email, password) => {
    const attempts = [
      () => api.post('/users', { name, mobile_no, e_mail: email, password }),
      () => api.post('/users', { name, mobile_no, email, password }),
      () => api.post('/auth/register', { name, mobile_no, e_mail: email, password }),
      () => api.post('/auth/register', { name, mobile_no, email, password }),
    ];

    let lastError;
    for (const attempt of attempts) {
      try {
        return await attempt();
      } catch (error) {
        lastError = error;
        const status = error?.response?.status;
        if (status && status < 500 && status !== 404 && status !== 422) {
          throw error;
        }
      }
    }
    throw lastError;
  },
  logout: async () => {
    await AsyncStorage.multiRemove(['userToken', 'userData']);
    return { success: true };
  },
};

export const waterLevelAPI = {
  getCurrent: async (userId) => {
    const resolvedUserId = userId || (await getStoredUserId());
    if (!resolvedUserId) {
      const message = 'Missing user_id when requesting current water level';
      console.warn('[waterLevelAPI] ' + message);
      throw new Error(message);
    }

    const paramVariants = [
      { user_id: resolvedUserId },
      { userId: resolvedUserId },
      { id: resolvedUserId },
    ];
    const endpoints = ['/api/water-level/current', '/water-level/current', '/api/water-level'];

    let lastError;
    for (const endpoint of endpoints) {
      for (const params of paramVariants) {
        try {
          console.log('[waterLevelAPI] GET', endpoint, 'params', params);
          return await api.get(endpoint, { params });
        } catch (error) {
          lastError = error;
          const status = error?.response?.status;
          // Keep trying only on "not found/forbidden"-style mismatches.
          if (status && ![403, 404, 422].includes(status)) {
            throw error;
          }
        }
      }
    }
    throw lastError;
  },
  getHistory: async (arg1 = '24h', arg2) => {
    const isLegacyCall = arg2 === undefined;
    const period = isLegacyCall ? arg1 : arg2;
    const userId = isLegacyCall ? undefined : arg1;
    const resolvedUserId = userId || (await getStoredUserId());
    const paramVariants = [
      { period, user_id: resolvedUserId },
      { period, userId: resolvedUserId },
      { period, id: resolvedUserId },
      { period },
    ];
    const endpoints = ['/api/water-level/history', '/water-level/history', '/api/water-level'];

    let lastError;
    for (const endpoint of endpoints) {
      for (const params of paramVariants) {
        try {
          return await api.get(endpoint, { params });
        } catch (error) {
          lastError = error;
          const status = error?.response?.status;
          if (status && ![403, 404, 422].includes(status)) {
            throw error;
          }
        }
      }
    }
    throw lastError;
  },
};

const SETTINGS_METHODS = ['put', 'patch', 'post'];
const SETTINGS_SOFT_STATUSES = [400, 403, 404, 405, 422];
const SETTINGS_READ_SOFT_STATUSES = [400, 403, 404, 422];

const trySettingsWrite = async (endpoints, payloads) => {
  let lastError;
  for (const endpoint of endpoints) {
    for (const payload of payloads) {
      for (const method of SETTINGS_METHODS) {
          try {
            return await api.request({
              method,
              url: endpoint,
              data: payload,
              __expectedStatuses: SETTINGS_SOFT_STATUSES,
            });
          } catch (error) {
          lastError = error;
          const status = error?.response?.status;
          if (status && !SETTINGS_SOFT_STATUSES.includes(status)) {
            throw error;
          }
        }
      }
    }
  }
  throw lastError;
};

const buildSettingsPayloadsWithUserId = async (basePayloads) => {
  const userId = await getStoredUserId();
  if (!userId) return basePayloads;

  const payloads = [];
  for (const payload of basePayloads) {
    payloads.push(payload);
    payloads.push({ ...payload, user_id: userId });
    payloads.push({ ...payload, userId });
    payloads.push({ ...payload, id: userId });
  }
  return payloads;
};

export const settingsAPI = {
  saveThresholds: async (highThreshold, lowThreshold) => {
    const combinedEndpoints = [
      '/api/settings/put',
      '/api/settings/post',
      '/api/settings',
    ];
    const combinedPayloads = await buildSettingsPayloadsWithUserId([
      { high_threshold: highThreshold, low_threshold: lowThreshold },
      { alertThreshold: highThreshold, lowAlertThreshold: lowThreshold },
      { highAlertThreshold: highThreshold, lowAlertThreshold: lowThreshold },
      { high_alert_threshold: highThreshold, low_alert_threshold: lowThreshold },
      { highThreshold, lowThreshold },
      { max_threshold: highThreshold, min_threshold: lowThreshold },
    ]);

    try {
      return await trySettingsWrite(combinedEndpoints, combinedPayloads);
    } catch (_error) {
      // Some backends only expose single-field threshold endpoints.
      await settingsAPI.setAlertThreshold(highThreshold);
      await settingsAPI.setLowAlertThreshold(lowThreshold);
      return { data: { success: true } };
    }
  },
  setAlertThreshold: async (threshold) => {
    const endpoints = [
      '/api/settings/put',
      '/api/settings/post',
      '/api/settings',
    ];
    const payloads = await buildSettingsPayloadsWithUserId([
      { high_threshold: threshold },
      { alertThreshold: threshold },
      { highAlertThreshold: threshold },
      { high_alert_threshold: threshold },
      { threshold },
      { value: threshold },
    ]);

    return trySettingsWrite(endpoints, payloads);
  },
  setLowAlertThreshold: async (threshold) => {
    const endpoints = [
      '/api/settings/put',
      '/api/settings/post',
      '/api/settings',
    ];
    const payloads = await buildSettingsPayloadsWithUserId([
      { low_threshold: threshold },
      { lowAlertThreshold: threshold },
      { low_alert_threshold: threshold },
      { threshold },
      { value: threshold },
    ]);

    return trySettingsWrite(endpoints, payloads);
  },
  getSettings: async () => {
    const endpoints = [
      '/api/settings/get',
      '/api/settings',
    ];
    const userId = await getStoredUserId();
    const paramVariants = userId
      ? [{ user_id: userId }, { userId }, { id: userId }]
      : [{}];

    let lastError;
    for (const endpoint of endpoints) {
      for (const params of paramVariants) {
        try {
          return await api.get(endpoint, {
            params,
            __expectedStatuses: SETTINGS_READ_SOFT_STATUSES,
          });
        } catch (error) {
          lastError = error;
          const status = error?.response?.status;
          if (status && !SETTINGS_READ_SOFT_STATUSES.includes(status)) {
            throw error;
          }
        }
      }
    }
    throw lastError;
  },
};

export { API_URL, API_URLS };
export default api;
