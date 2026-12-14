import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Notice, T } from '@/components/ui';
import { WebView, type WebMessage } from '@/components/WebView';
import { api, ApiError } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { C, S } from '@/lib/theme';
import { useTickets } from '@/lib/tickets';

/**
 * Razorpay Checkout in a web view (UPI, cards, netbanking, wallets). Checkout reports the
 * payment here; the server checks it with Razorpay before booking, so nothing on the phone is
 * trusted for the amount or the outcome.
 */
export default function Pay() {
  const { url } = useLocalSearchParams<{ url: string }>();
  const tickets = useTickets();
  const nav = useNavigation();
  const [state, setState] = useState<'paying' | 'confirming' | 'failed'>('paying');
  const [message, setMessage] = useState<string | null>(null);
  const done = useRef(false);
  const valid = typeof url === 'string' && url.startsWith(`${API_URL}/m/pay?`);

  // While confirming, closing the screen would hide the result: block it.
  useEffect(() => nav.setOptions({ gestureEnabled: state !== 'confirming', headerBackVisible: state !== 'confirming' }), [nav, state]);

  const onMessage = async (ev: WebMessage) => {
    let m: { type?: string; orderId?: string; paymentId?: string; signature?: string; message?: string };
    try {
      m = JSON.parse(ev.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'dismissed' && !done.current) router.back();
    else if (m.type === 'failed') {
      setState('failed');
      setMessage(m.message ?? "The payment didn't go through.");
    } else if (m.type === 'paid' && m.orderId && m.paymentId && m.signature && !done.current) {
      done.current = true;
      setState('confirming');
      try {
        const { ref } = await api.completePayment(m.orderId, m.paymentId, m.signature);
        const { booking } = await api.booking(ref).catch(() => ({ booking: null }));
        if (booking) await tickets.remember(booking);
        else void tickets.sync();
        router.dismissAll();
        router.push({ pathname: '/booking/[ref]', params: { ref, new: '1' } });
      } catch (e) {
        setState('failed');
        setMessage(e instanceof ApiError ? e.message : "We couldn't confirm the payment. If money left your account, it will be booked or refunded automatically.");
      }
    }
  };

  if (!valid) {
    return (
      <View style={{ flex: 1, padding: S.xl, justifyContent: 'center' }}>
        <Notice tone="error" text="This payment link isn't valid." />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      {state !== 'confirming' && state !== 'failed' && (
        <WebView
          source={{ uri: url }}
          onMessage={onMessage}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          sharedCookiesEnabled
          setSupportMultipleWindows={false}
          originWhitelist={['https://*', 'upi:*', 'intent:*', 'tez:*', 'phonepe:*', 'paytmmp:*']}
          startInLoadingState
          style={{ backgroundColor: C.ink }}
        />
      )}
      {state === 'confirming' && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xl }}>
          <ActivityIndicator color={C.white} size="large" />
          <T style={{ color: C.white, marginTop: S.lg, textAlign: 'center' }}>Payment received. Booking your seats…</T>
        </View>
      )}
      {state === 'failed' && (
        <View style={{ flex: 1, justifyContent: 'center', padding: S.xl, gap: S.lg, backgroundColor: C.paper }}>
          <Notice tone="error" text={message ?? "The payment didn't go through."} />
          <Button title="Back to your seats" onPress={() => router.back()} />
        </View>
      )}
    </View>
  );
}
