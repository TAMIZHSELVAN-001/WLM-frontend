import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './api';

const ADMIN_ROLE_VALUES = new Set(['admin', 'administrator']);
const CREATE_USER_SOFT_STATUSES = [400, 403, 404, 405, 422];

const normalizeStoredUser = (user) => {
  if (!user || typeof user !== 'object') return null;

  const userId = user.user_id ?? user.id ?? user.userId;
  if (!userId) return null;

  return {
    ...user,
    user_id: userId,
  };
};

export const isAdminUser = (user) => {
  if (!user || typeof user !== 'object') return false;

  const adminFlag = user.is_admin ?? user.isAdmin;
  if (typeof adminFlag === 'boolean') return adminFlag;
  if (typeof adminFlag === 'number') return adminFlag === 1;

  if (typeof adminFlag === 'string') {
    const normalizedFlag = adminFlag.trim().toLowerCase();
    if (['1', 'true', 'yes'].includes(normalizedFlag)) {
      return true;
    }
  }

  const role = user.role ?? user.user_role;
  if (typeof role === 'string') {
    return ADMIN_ROLE_VALUES.has(role.trim().toLowerCase());
  }

  return false;
};

const getStoredUser = async () => {
  const userData = await AsyncStorage.getItem('userData');
  if (!userData) return null;

  try {
    const parsedUser = JSON.parse(userData);
    const normalizedUser = normalizeStoredUser(parsedUser);

    if (!normalizedUser) {
      await AsyncStorage.removeItem('userData');
      return null;
    }

    if (parsedUser?.user_id !== normalizedUser.user_id) {
      await AsyncStorage.setItem('userData', JSON.stringify(normalizedUser));
    }

    return normalizedUser;
  } catch (error) {
    console.error('[Admin Check] Failed to parse stored user data:', error);
    await AsyncStorage.multiRemove(['userToken', 'userData']);
    return null;
  }
};

const requireStoredUser = async () => {
  const user = await getStoredUser();
  if (!user) {
    throw new Error('User data is missing. Please login again.');
  }

  return user;
};

const getAdminRequestConfig = async () => {
  const user = await requireStoredUser();

  return {
    headers: {
      'x-user-id': user.user_id,
    },
  };
};

const buildCreateUserPayloads = (userData, options = {}) => {
  const {
    includeAdminFlags = true,
  } = options;

  const name = typeof userData?.name === 'string' ? userData.name.trim() : '';
  const email = typeof userData?.e_mail === 'string' ? userData.e_mail.trim() : '';
  const mobile = typeof userData?.mobile_no === 'string' ? userData.mobile_no.trim() : '';
  const password = typeof userData?.password === 'string' ? userData.password : '';

  const basePayload = {
    name,
    ...(mobile ? { mobile_no: mobile } : {}),
    ...(password ? { password } : {}),
  };

  const adminFlags = includeAdminFlags
    ? {
        is_active: Boolean(userData?.is_active),
        is_admin: Boolean(userData?.is_admin),
      }
    : {};

  const altAdminFlags = includeAdminFlags
    ? {
        isActive: Boolean(userData?.is_active),
        isAdmin: Boolean(userData?.is_admin),
      }
    : {};

  return [
    { ...basePayload, ...adminFlags, e_mail: email },
    { ...basePayload, ...adminFlags, email },
    { ...basePayload, ...altAdminFlags, e_mail: email },
    { ...basePayload, ...altAdminFlags, email },
  ];
};

export const checkAdminAccess = async () => {
  try {
    // First get stored user to get user_id
    const storedUser = await getStoredUser();
    if (!storedUser?.user_id) {
      console.warn('[Admin Check] No user_id in storage');
      return false;
    }

    // Try to verify admin access via API
    try {
      const response = await api.get('/admin/me', {
        headers: {
          'x-user-id': storedUser.user_id,
        },
      });

      if (response.data?.success && response.data?.user) {
        // Update stored user data with fresh server data
        await AsyncStorage.setItem('userData', JSON.stringify(response.data.user));
        console.log('[Admin Check] API verification successful');
        return true;
      }

      return false;
    } catch (apiError) {
      // If API fails with 403/401, user is not admin
      const status = apiError?.response?.status;
      if (status === 401 || status === 403) {
        console.warn('[Admin Check] API returned auth error:', status);
        return false;
      }

      // For network errors, fall back to local check
      if (!apiError.response) {
        console.warn('[Admin Check] Network error, falling back to local check');
        return isAdminUser(storedUser);
      }

      // For other errors, deny access
      console.error('[Admin Check] API error:', apiError.message);
      return false;
    }
  } catch (error) {
    console.error('[Admin Check] Fatal error:', error);
    return false;
  }
};

export const getAdminStats = async () => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.get('/admin/stats', config);
    return response.data;
  } catch (error) {
    console.error('Get admin stats error:', error);
    throw error;
  }
};

export const getAllUsers = async (page = 1, search = '') => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.get('/admin/users', {
      ...config,
      params: { page, limit: 20, search },
    });

    return response.data;
  } catch (error) {
    console.error('Get users error:', error);
    throw error;
  }
};

export const createUser = async (userData) => {
  const config = await getAdminRequestConfig();
  const adminPayloads = buildCreateUserPayloads(userData, { includeAdminFlags: true });
  const fallbackPayloads = buildCreateUserPayloads(userData, { includeAdminFlags: false });
  const attempts = [
    ...adminPayloads.map(payload => () => api.post('/admin/users', payload, config)),
    ...fallbackPayloads.map(payload => () => api.post('/users', payload, config)),
    ...fallbackPayloads.map(payload => () => api.post('/auth/register', payload, config)),
  ];

  let lastError;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;

      if (status && !CREATE_USER_SOFT_STATUSES.includes(status)) {
        throw error;
      }
    }
  }

  throw lastError;
};

export const getUserDetails = async (userId) => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.get(`/admin/users/${userId}`, config);
    return response.data;
  } catch (error) {
    console.error('Get user details error:', error);
    throw error;
  }
};

export const updateUser = async (userId, updates) => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.put(`/admin/users/${userId}`, updates, config);
    return response.data;
  } catch (error) {
    console.error('Update user error:', error);
    throw error;
  }
};

export const deleteUser = async (userId) => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.delete(`/admin/users/${userId}`, config);
    return response.data;
  } catch (error) {
    console.error('Delete user error:', error);
    throw error;
  }
};

export const getAllTanks = async (userId = null, page = 1, status = 'all') => {
  try {
    const config = await getAdminRequestConfig();
    const params = { page, limit: 20, status };
    if (userId) params.user_id = userId;

    const response = await api.get('/admin/tanks', {
      ...config,
      params,
    });

    return response.data;
  } catch (error) {
    console.error('Get tanks error:', error);
    throw error;
  }
};

export const createTank = async (tankData) => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.post('/admin/tanks', tankData, config);
    return response.data;
  } catch (error) {
    console.error('Create tank error:', error);
    throw error;
  }
};

export const updateTank = async (tankId, updates) => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.put(`/admin/tanks/${tankId}`, updates, config);
    return response.data;
  } catch (error) {
    console.error('Update tank error:', error);
    throw error;
  }
};

export const deleteTank = async (tankId) => {
  try {
    const config = await getAdminRequestConfig();
    const response = await api.delete(`/admin/tanks/${tankId}`, config);
    return response.data;
  } catch (error) {
    console.error('Delete tank error:', error);
    throw error;
  }
};
