import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useColorScheme,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';

const getTheme = (isDark: boolean) => {
  if (isDark) {
    return {
      bg: ['#05070D', '#0B1220', '#151A2B'] as const,
      panel: 'rgba(17, 24, 39, 0.92)',
      panelBorder: 'rgba(246, 231, 193, 0.28)',
      badgeBg: 'rgba(246, 231, 193, 0.15)',
      badgeText: '#F6E7C1',
      title: '#FAF3DF',
      subtitle: '#C9BA98',
      inputBg: 'rgba(10, 14, 24, 0.95)',
      inputBorder: 'rgba(246, 231, 193, 0.24)',
      text: '#F5F0E2',
      placeholder: '#8C826F',
      icon: '#E7D7AE',
      btn: ['#B58A3A', '#E3C57B'] as const,
      link: '#B6A683',
      linkBold: '#F3DFAB',
      infoBg: 'rgba(246, 231, 193, 0.08)',
      infoText: '#E8D8AE',
    };
  }

  return {
    bg: ['#1C150A', '#2B2110', '#3A2E16'] as const,
    panel: 'rgba(255, 251, 242, 0.94)',
    panelBorder: 'rgba(132, 94, 40, 0.35)',
    badgeBg: 'rgba(181, 138, 58, 0.13)',
    badgeText: '#7B5920',
    title: '#3A2A0F',
    subtitle: '#7A6233',
    inputBg: '#FFF8EA',
    inputBorder: 'rgba(147, 111, 54, 0.35)',
    text: '#2E220E',
    placeholder: '#967A45',
    icon: '#956E2D',
    btn: ['#8C6428', '#C19952'] as const,
    link: '#7A6132',
    linkBold: '#4D350F',
    infoBg: 'rgba(181, 138, 58, 0.1)',
    infoText: '#6A4A19',
  };
};

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const scheme = useColorScheme();
  const theme = getTheme(scheme === 'dark');

  const handleRegister = async () => {
    if (!name || !mobileNo || !email || !password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    setLoading(true);
    const result = await register(
      name.trim(),
      mobileNo.trim(),
      email.trim(),
      password
    );
    setLoading(false);

    if (!result.success) {
      Alert.alert('Registration Failed', result.message);
      return;
    }

    Alert.alert('Success', 'Account created successfully');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.screen}
    >
      <LinearGradient colors={theme.bg} style={styles.background}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { backgroundColor: theme.panel, borderColor: theme.panelBorder }]}>
            <View style={styles.topRow}>
              <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
                <Text style={[styles.badgeText, { color: theme.badgeText }]}>NEW USER</Text>
              </View>
              <Ionicons name="planet-outline" size={18} color={theme.badgeText} />
            </View>

            <Text style={[styles.title, { color: theme.title }]}>Create Account</Text>
            <Text style={[styles.subtitle, { color: theme.subtitle }]}>
              Set up your profile and start tracking water levels.
            </Text>

            <View style={[styles.infoStrip, { backgroundColor: theme.infoBg }]}>
              <Ionicons name="flash-outline" size={15} color={theme.infoText} />
              <Text style={[styles.infoText, { color: theme.infoText }]}>Setup takes less than a minute</Text>
            </View>

            <View style={[styles.inputRow, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}>
              <Ionicons name="person-outline" size={17} color={theme.icon} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Full Name"
                placeholderTextColor={theme.placeholder}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>

            <View style={[styles.inputRow, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}>
              <Ionicons name="call-outline" size={17} color={theme.icon} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Mobile Number"
                placeholderTextColor={theme.placeholder}
                value={mobileNo}
                onChangeText={setMobileNo}
                keyboardType="phone-pad"
              />
            </View>

            <View style={[styles.inputRow, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}>
              <Ionicons name="mail-outline" size={17} color={theme.icon} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Email Address"
                placeholderTextColor={theme.placeholder}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={[styles.inputRow, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}>
              <Ionicons name="lock-closed-outline" size={17} color={theme.icon} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Password"
                placeholderTextColor={theme.placeholder}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowPassword(prev => !prev)}
                style={styles.eyeButton}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.icon} />
              </TouchableOpacity>
            </View>

            <View style={[styles.inputRow, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}>
              <Ionicons name="shield-checkmark-outline" size={17} color={theme.icon} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Confirm Password"
                placeholderTextColor={theme.placeholder}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword(prev => !prev)}
                style={styles.eyeButton}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
              >
                <Ionicons
                  name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={theme.icon}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.buttonWrap, loading && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={loading}
            >
              <LinearGradient colors={theme.btn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.button}>
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>CREATE ACCOUNT</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => router.back()} disabled={loading}>
              <Text style={[styles.linkText, { color: theme.link }]}>
                Already have an account?{' '}
                <Text style={[styles.linkBold, { color: theme.linkBold }]}>Sign In</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  background: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  card: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    fontFamily: 'serif',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 5,
    marginBottom: 14,
    lineHeight: 20,
  },
  infoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 14,
    gap: 6,
  },
  infoText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    marginBottom: 11,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 12,
    paddingLeft: 8,
  },
  eyeButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 8,
  },
  button: {
    paddingVertical: 13,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#1A1307',
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  linkText: {
    textAlign: 'center',
    marginTop: 15,
    fontSize: 14,
  },
  linkBold: {
    fontWeight: '800',
  },
});
