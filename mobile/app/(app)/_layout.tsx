import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="scanner" />
      <Stack.Screen name="breakdown" />
      <Stack.Screen name="paywall" />
      <Stack.Screen name="profile-settings" />
      <Stack.Screen name="report/[scanId]" />
      <Stack.Screen name="feedback" />
    </Stack>
  );
}
