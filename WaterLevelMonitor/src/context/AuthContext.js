import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useSegments } from 'expo-router';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

const normalizeUser = (user) => {
  if (!user || typeof user !== 'object') return null;

  const userId = user.user_id || user.id || user.userId;
  if (!userId) return null;

  return {
    ...user,
    user_id: userId,
  };
};

const extractUserFromResponse = (response) => {
  const body = response?.data || {};
  const user = body.user || body.data?.user || body.data || body.result?.user || body.result || null;

  return normalizeUser(user);
};

const extractTokenFromResponse = (response, userData) => {
  const body = response?.data || {};
  const token = body.token || body.accessToken || body.data?.token || body.data?.accessToken || null;

  return token || `user_${userData.user_id}_${Date.now()}`;
};

const extractErrorMessage = (error, fallbackMessage) => {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallbackMessage
  );
};

const clearStoredSession = async () => {
  await AsyncStorage.multiRemove(['userToken', 'userData']);
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

export function AuthProvider({ children }) {
  const [userToken, setUserToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    checkToken();
  }, []);

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const userIsAdmin = user?.is_admin || user?.isAdmin || false;

    if (!userToken && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (userToken && inAuthGroup) {
      router.replace(userIsAdmin ? '/(admin)' : '/(app)');
    }
  }, [userToken, user, segments, isLoading, router]);

  const checkToken = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userData = await AsyncStorage.getItem('userData');

      if (!token) {
        if (userData) {
          await AsyncStorage.removeItem('userData');
        }
        setUserToken(null);
        setUser(null);
        return;
      }

      const normalizedUser = userData ? normalizeUser(JSON.parse(userData)) : null;

      if (!normalizedUser) {
        await clearStoredSession();
        setUserToken(null);
        setUser(null);
        return;
      }

      setUserToken(token);
      setUser(normalizedUser);
      await AsyncStorage.setItem('userData', JSON.stringify(normalizedUser));
    } catch (e) {
      console.log('Error loading token:', e);
      await clearStoredSession();
      setUserToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email, password, options = {}) => {
    const { redirect = true, redirectPath = '/(app)' } = options;
    try {
      console.log('[Auth] Logging in:', email);
      const response = await authAPI.login(email, password);
      const userData = extractUserFromResponse(response);

      if (!userData) {
        throw new Error('Invalid response from server');
      }

      const token = extractTokenFromResponse(response, userData);

      await AsyncStorage.setItem('userToken', token);
      await AsyncStorage.setItem('userData', JSON.stringify(userData));

      setUserToken(token);
      setUser(userData);

      if (redirect) {
        router.replace(redirectPath);
      }

      console.log('[Auth] Login successful');
      return { success: true, user: userData };
    } catch (error) {
      console.log('[Auth] Login error:', error.response?.data || error.message);
      return {
        success: false,
        message: extractErrorMessage(error, 'Login failed. Please check your credentials.'),
      };
    }
  };

  const register = async (name, mobile_no, email, password, options = {}) => {
    const { redirect = true, redirectPath = '/(app)' } = options;
    try {
      console.log('[Auth] Registering:', email);
      const response = await authAPI.register(name, mobile_no, email, password);
      const userData = extractUserFromResponse(response);

      if (!userData) {
        throw new Error('Invalid response from server');
      }

      const token = extractTokenFromResponse(response, userData);

      await AsyncStorage.setItem('userToken', token);
      await AsyncStorage.setItem('userData', JSON.stringify(userData));

      setUserToken(token);
      setUser(userData);

      if (redirect) {
        router.replace(redirectPath);
      }

      console.log('[Auth] Registration successful');
      return { success: true, user: userData };
    } catch (error) {
      console.log('[Auth] Register error:', error.response?.data || error.message);
      return {
        success: false,
        message: extractErrorMessage(error, 'Registration failed. Please try again.'),
      };
    }
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.log('[Auth] Logout API error:', error);
    } finally {
      await AsyncStorage.removeItem('userToken');
      await AsyncStorage.removeItem('userData');
      setUserToken(null);
      setUser(null);
      console.log('[Auth] Logged out');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        userToken,
        user,
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
