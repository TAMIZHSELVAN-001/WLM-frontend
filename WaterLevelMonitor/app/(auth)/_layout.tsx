import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#05070D' },
      }}
    >
      <Stack.Screen name="admin-login" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
