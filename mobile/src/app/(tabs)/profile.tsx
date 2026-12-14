import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useCity } from '@/lib/city';
import { API_URL, APP_VERSION } from '@/lib/config';
import { C, S } from '@/lib/theme';

const LINKS = [
  ['Help and contact', '/contact'],
  ['Refunds and cancellations', '/refunds'],
  ['Terms of use', '/terms'],
  ['Privacy policy', '/privacy'],
] as const;

export default function Profile() {
  const { user, signOut } = useAuth();
  const { city } = useCity();
  const open = (path: string) => WebBrowser.openBrowserAsync(`${API_URL}${path}`).catch(() => {});
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg }}>
        <T variant="title">Profile</T>
        {user ? (
          <Card style={{ gap: 4 }}>
            <T variant="heading">{user.name}</T>
            <T variant="small">{user.email}</T>
            {user.role !== 'customer' && <T variant="small">Role: {user.role}. Organiser and admin tools are on the website.</T>}
          </Card>
        ) : (
          <Card style={{ gap: S.md }}>
            <T>Sign in to book seats and keep your tickets on this phone.</T>
            <Button title="Sign in" onPress={() => router.push('/sign-in')} />
            <Button title="Create an account" kind="ghost" onPress={() => router.push('/sign-up')} />
          </Card>
        )}
        <Card>
          <Pressable onPress={() => router.push('/cities')} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T>City</T>
            <T style={{ fontWeight: '700' }}>{city.name} ›</T>
          </Pressable>
        </Card>
        <Card style={{ gap: S.md }}>
          {LINKS.map(([label, path]) => (
            <Pressable key={path} onPress={() => open(path)} accessibilityRole="link">
              <T>{label}</T>
            </Pressable>
          ))}
        </Card>
        {user && (
          <Button
            title="Sign out"
            kind="ghost"
            onPress={() =>
              Alert.alert('Sign out?', 'Tickets saved on this phone are removed. They come back when you sign in again.', [
                { text: 'Stay signed in', style: 'cancel' },
                { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
              ])
            }
          />
        )}
        <View style={{ alignItems: 'center' }}>
          <T variant="small">Grandstand {APP_VERSION}</T>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
