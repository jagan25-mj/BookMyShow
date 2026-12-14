import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { C, S } from '@/lib/theme';
import { T } from './ui';

/** A thin bar while the phone has no connection. Saved tickets keep working. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)), []);
  return online;
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <View style={{ backgroundColor: C.ink, paddingVertical: 6, paddingHorizontal: S.lg }} accessibilityRole="alert">
      <T variant="small" style={{ color: C.white, textAlign: 'center' }}>You're offline. Your saved tickets still work.</T>
    </View>
  );
}
