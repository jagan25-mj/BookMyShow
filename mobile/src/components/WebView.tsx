import type { ComponentType, Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

/**
 * react-native-webview with the props this app uses, typed by hand: the package's own prop
 * types collapse to `never` against React Native 0.88's view types.
 */
export interface WebViewHandle {
  injectJavaScript(script: string): void;
  reload(): void;
}

export interface WebMessage {
  nativeEvent: { data: string };
}

export interface WebViewProps {
  ref?: Ref<WebViewHandle>;
  testID?: string;
  source: { uri: string };
  style?: StyleProp<ViewStyle>;
  onMessage?(e: WebMessage): void;
  originWhitelist?: string[];
  onShouldStartLoadWithRequest?(r: { url: string; isTopFrame?: boolean }): boolean;
  setSupportMultipleWindows?: boolean;
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  thirdPartyCookiesEnabled?: boolean;
  sharedCookiesEnabled?: boolean;
  allowsBackForwardNavigationGestures?: boolean;
  bounces?: boolean;
  overScrollMode?: 'always' | 'content' | 'never';
  webviewDebuggingEnabled?: boolean;
  startInLoadingState?: boolean;
  onError?(): void;
  onHttpError?(e: { nativeEvent: { statusCode: number } }): void;
  onContentProcessDidTerminate?(): void;
  onRenderProcessGone?(): void;
}

export const WebView = RNWebView as unknown as ComponentType<WebViewProps>;
