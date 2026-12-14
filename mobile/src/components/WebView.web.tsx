import { View } from 'react-native';
import { C, S } from '@/lib/theme';
import { T } from './ui';
import type { WebViewProps } from './WebView';

export type { WebMessage, WebViewHandle, WebViewProps } from './WebView';

/** The app's web preview has no native web view: the 3D seat map lives on the phones. */
export function WebView({ style }: WebViewProps) {
  return (
    <View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xl, backgroundColor: C.ink }, style]}>
      <T style={{ color: C.white, textAlign: 'center' }}>The 3D seat map opens in the Android and iOS apps.</T>
    </View>
  );
}
