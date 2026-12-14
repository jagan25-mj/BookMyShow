import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ErrorState, Loading, Notice, T } from '@/components/ui';
import { WebView, type WebMessage, type WebViewHandle } from '@/components/WebView';
import { api, ApiError } from '@/lib/api';
import { useAsync } from '@/lib/use-async';
import { useAuth } from '@/lib/auth';
import { API_URL, SEAT_POLL_MS } from '@/lib/config';
import { countdown, dateTimeLabel, rupees } from '@/lib/format';
import { dropTaken, secondsLeft, takenSeats, tapSeat } from '@/lib/selection';
import { C, R, S } from '@/lib/theme';
import { useTickets } from '@/lib/tickets';
import type { EventResponse, Hold, Quote, SeatInfo, SeatState } from '@/lib/types';

const LEGEND = [
  [C.seatFree, 'Free'],
  [C.vip, 'VIP'],
  [C.seatSelected, 'Yours'],
  [C.seatHeld, 'Held'],
  [C.bad, 'Booked'],
] as const;

export default function Book() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const tickets = useTickets();
  const web = useRef<WebViewHandle>(null);
  const loaded = useAsync(
    () => Promise.all([api.event(id), api.config().then((c) => c.payments, () => false)]),
    [id],
    'Could not load this show.',
  );
  const data: EventResponse | null = loaded.data?.[0] ?? null;
  const payments = loaded.data?.[1] ?? false;
  const loadError = loaded.error;
  const load = loaded.reload;
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [state, setState] = useState<SeatState>({ held: [], booked: [], blocked: [], mine: null });
  const [selected, setSelected] = useState<number[]>([]);
  const [hold, setHoldState] = useState<Hold | null>(null);
  const [info, setInfo] = useState<Map<number, SeatInfo>>(new Map());
  const [quote, setQuote] = useState<Quote | null>(null);
  const [promo, setPromo] = useState('');
  const [applied, setApplied] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'hold' | 'promo' | 'confirm' | 'release'>(null);
  const [now, setNow] = useState(() => Date.now());

  /** A new hold (or none) always starts without a price or an applied offer. */
  const setHold = useCallback((h: Hold | null) => {
    setHoldState(h);
    setQuote(null);
    setApplied(null);
  }, []);

  // The 3D page's callbacks and the poll read the latest values through this.
  const live = useRef({ selected, hold, state });
  useEffect(() => {
    live.current = { selected, hold, state };
  }, [selected, hold, state]);
  const eventId = data?.event.id;

  /** Sends seat colours and the selection to the 3D page. */
  const push = useCallback((s: SeatState, sel: number[], own: number[]) => {
    const mine = new Set(own);
    const held = s.held.filter((i) => !mine.has(i));
    web.current?.injectJavaScript(
      `window.gs && (window.gs.setSeats(${JSON.stringify(held)}, ${JSON.stringify(s.booked)}, ${JSON.stringify(s.blocked)}), window.gs.setSelected(${JSON.stringify(sel)})); true;`,
    );
  }, []);
  const describe = useCallback((seats: number[]) => {
    if (seats.length) web.current?.injectJavaScript(`window.gs && window.gs.describe(${JSON.stringify(seats)}); true;`);
  }, []);

  const refresh = useCallback(async () => {
    if (!eventId) return;
    try {
      const s = await api.seatState(eventId);
      const cur = live.current;
      // The server's word on this person's hold wins (it may have run out, or been made elsewhere).
      if (s.mine && !cur.hold) {
        setHold(s.mine);
        setSelected(s.mine.seats);
        describe(s.mine.seats);
      } else if (!s.mine && cur.hold && secondsLeft(cur.hold.expiresAt) > 0 && user) {
        setHold(null);
        setError('Your hold ended and the seats were released.');
      }
      setState(s);
      if (!s.mine && !cur.hold) {
        const { kept, lost } = dropTaken(cur.selected, takenSeats(s));
        if (lost) {
          setSelected(kept);
          setNotice(lost === 1 ? 'A seat you picked was just taken by someone else.' : 'Seats you picked were just taken by someone else.');
        }
      }
    } catch {
      // A missed poll is harmless; the next one catches up.
    }
  }, [eventId, describe, user, setHold]);

  // Poll while this screen is in front and the app is open.
  useFocusEffect(
    useCallback(() => {
      if (!eventId) return;
      void refresh();
      const t = setInterval(() => AppState.currentState === 'active' && void refresh(), SEAT_POLL_MS);
      return () => clearInterval(t);
    }, [eventId, refresh]),
  );

  useEffect(() => {
    if (mapReady) push(state, selected, hold?.seats ?? []);
  }, [mapReady, state, selected, hold, push]);

  // Hold countdown; when it reaches zero the seats go back on sale.
  const expiresAt = hold?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (secondsLeft(expiresAt, at) === 0) {
        setHold(null);
        setError('Your 10 minutes ran out and the seats were released.');
        void refresh();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [expiresAt, refresh, setHold]);
  const left = secondsLeft(hold?.expiresAt, now);

  const holdId = hold?.holdId;
  useEffect(() => {
    let current = true;
    if (holdId) api.quote(holdId).then((q) => current && setQuote(q), () => {});
    return () => {
      current = false;
    };
  }, [holdId]);

  const onMessage = useCallback((ev: WebMessage) => {
    let m: { type?: string; index?: number; info?: SeatInfo | null; seats?: SeatInfo[]; message?: string };
    try {
      m = JSON.parse(ev.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'ready') {
      setMapReady(true);
      describe(live.current.selected);
    } else if (m.type === 'error') {
      setMapError(m.message ?? 'The 3D seat map could not start on this phone.');
    } else if (m.type === 'info' && m.seats) {
      setInfo((cur) => new Map([...cur, ...m.seats!.map((s) => [s.index, s] as const)]));
    } else if (m.type === 'tap' && typeof m.index === 'number' && data) {
      const cur = live.current;
      if (m.info) setInfo((map) => new Map(map).set(m.index!, m.info!));
      const r = tapSeat(m.index, cur.selected, takenSeats(cur.state, cur.hold?.seats), data.event.max_per_order, !!cur.hold);
      if (r.kind === 'notice') setNotice(r.message);
      else {
        setSelected(r.selected);
        setNotice(null);
        setError(null);
      }
    }
  }, [data, describe]);

  const prices = useMemo(() => new Map((data?.event.prices ?? []).map((p) => [p.price_category, p])), [data]);
  const seats = useMemo(
    () => selected.map((i) => {
      const s = info.get(i);
      const p = s && data?.seatMap ? prices.get(data.seatMap.sectionCategory[s.sectionIndex]) : undefined;
      return { index: i, info: s, price: p };
    }),
    [selected, info, prices, data],
  );
  const subtotal = seats.reduce((n, s) => n + (s.price?.price_paise ?? 0), 0);
  const needsPayment = payments && (quote?.total ?? 0) >= 100;

  const fail = (e: unknown) => {
    const msg = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.';
    setError(msg);
    return e;
  };

  const doHold = async () => {
    if (!user) {
      router.push('/sign-in');
      return;
    }
    if (!eventId) return;
    setBusy('hold');
    setError(null);
    try {
      const r = await api.hold(eventId, selected);
      setHold({ holdId: r.holdId, seats: selected, expiresAt: r.expiresAt });
      setNotice(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const doRelease = async () => {
    if (!hold) return;
    setBusy('release');
    await api.release(hold.holdId).catch(() => {});
    setHold(null);
    setBusy(null);
    void refresh();
  };

  const doPromo = async () => {
    if (!hold) return;
    const code = promo.trim().toUpperCase() || null;
    setBusy('promo');
    try {
      const q = await api.quote(hold.holdId, code);
      setQuote(q);
      setApplied(q.promoOk ? code : null);
      setError(code && !q.promoOk ? "That code isn't valid for this booking." : null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const finish = async (ref: string) => {
    try {
      const { booking } = await api.booking(ref);
      await tickets.remember(booking);
    } catch {
      void tickets.sync();
    }
    router.replace({ pathname: '/booking/[ref]', params: { ref, new: '1' } });
  };

  const doConfirm = async () => {
    if (!hold) return;
    setError(null);
    setBusy('confirm');
    try {
      if (needsPayment) {
        const p = await api.startPayment(hold.holdId, applied);
        setHoldState({ ...hold, expiresAt: p.expiresAt });
        router.push({ pathname: '/pay', params: { url: p.checkoutUrl } });
      } else {
        const r = await api.confirm(hold.holdId, applied);
        await finish(r.ref);
      }
    } catch (e) {
      fail(e);
      void refresh();
    } finally {
      setBusy(null);
    }
  };

  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  if (!data) return <Loading label="Opening the venue…" />;
  if (!data.seatMap) return <ErrorState message="This show has no seat map." />;
  const e = data.event;
  const isMovie = data.isMovie;
  const label = (s: SeatInfo | undefined, i: number) =>
    !s ? `Seat #${i + 1}` : isMovie ? `Row ${s.row} · Seat ${s.seat}` : `Block ${s.section} · Row ${s.row} · Seat ${s.seat}`;

  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      <Stack.Screen options={{ title: e.title }} />
      <View style={{ flex: 1 }}>
        <WebView
          ref={web}
          testID="seat-map"
          source={{ uri: data.seatMap.url }}
          onMessage={onMessage}
          originWhitelist={[API_URL, 'https://*']}
          onShouldStartLoadWithRequest={(r) => r.url.startsWith(API_URL) || r.url === 'about:blank'}
          setSupportMultipleWindows={false}
          javaScriptEnabled
          domStorageEnabled
          allowsBackForwardNavigationGestures={false}
          bounces={false}
          overScrollMode="never"
          webviewDebuggingEnabled={__DEV__}
          style={{ backgroundColor: C.ink }}
          onError={() => setMapError('The 3D seat map could not load. Check your connection.')}
          onHttpError={(ev) => ev.nativeEvent.statusCode >= 400 && setMapError('The 3D seat map could not load.')}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => web.current?.reload()}
        />
        {!mapReady && !mapError && (
          <View style={styles.overlay} pointerEvents="none">
            <ActivityIndicator color={C.white} />
            <T style={{ color: 'rgba(255,255,255,.75)', marginTop: S.md }}>Loading the 3D {isMovie ? 'hall' : 'venue'}…</T>
          </View>
        )}
        {mapError && (
          <View style={styles.overlay}>
            <T style={{ color: C.white, fontWeight: '700', textAlign: 'center' }}>The 3D seat map could not load.</T>
            <T style={{ color: 'rgba(255,255,255,.7)', textAlign: 'center', marginTop: S.sm }}>{mapError}</T>
            <Button title="Try again" kind="ghost" style={{ marginTop: S.lg, paddingHorizontal: S.xl }} onPress={() => { setMapError(null); setMapReady(false); web.current?.reload(); }} />
          </View>
        )}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ padding: S.lg, gap: S.md }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <View style={{ flex: 1 }}>
                <T variant="small" numberOfLines={1}>{dateTimeLabel(e.starts_at)} · {e.venue_name}</T>
                <T variant="heading">{hold ? 'Your held seats' : 'Your seats'} <T variant="small">{selected.length}/{e.max_per_order}</T></T>
              </View>
              {hold && (
                <View style={styles.timer} testID="hold-timer" accessibilityLabel={`Held for ${Math.floor(left / 60)} minutes ${left % 60} seconds`}>
                  <T style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{countdown(left)}</T>
                </View>
              )}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }} accessibilityLabel="Seat colours">
              {LEGEND.map(([c, l]) => (
                <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} />
                  <T variant="small" style={{ fontSize: 12 }}>{l}</T>
                </View>
              ))}
            </View>

            {!selected.length ? (
              <T variant="small">Tap a block to zoom in, then tap a seat to sit in it and see its view. Use “Select this seat” on its card, or switch to “Quick select” to pick several at once.</T>
            ) : (
              <View>
                {seats.map((s) => (
                  <View key={s.index} style={styles.seatRow} testID="selected-seat">
                    <View style={{ flex: 1 }}>
                      <T style={{ fontWeight: '600' }}>{label(s.info, s.index)}</T>
                      <T variant="small">{s.price ? `${s.price.label} · ${rupees(s.price.price_paise)}` : ''}</T>
                    </View>
                    <Pressable style={styles.mini} accessibilityRole="button" accessibilityLabel={`View from ${label(s.info, s.index)}`} onPress={() => web.current?.injectJavaScript(`window.gs && window.gs.viewSeat(${s.index}); true;`)}>
                      <T variant="small" style={{ color: C.ink }}>View</T>
                    </Pressable>
                    {!hold && (
                      <Pressable style={styles.mini} accessibilityRole="button" accessibilityLabel={`Remove ${label(s.info, s.index)}`} onPress={() => setSelected(selected.filter((i) => i !== s.index))}>
                        <T variant="small" style={{ color: C.bad }}>✕</T>
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}

            {notice && <Notice text={notice} />}
            {error && <Notice tone="error" text={error} />}

            {!hold ? (
              <>
                {!!selected.length && (
                  <View style={styles.line}><T>Tickets</T><T style={{ fontWeight: '700' }}>{rupees(subtotal)}</T></View>
                )}
                {!user && !!selected.length && <T variant="small">You'll sign in to hold these seats.</T>}
                <Button
                  testID="hold-seats"
                  busy={busy === 'hold'}
                  disabled={!data.onSale || !selected.length}
                  title={!data.onSale ? 'Not on sale' : selected.length ? `Hold ${selected.length} seat${selected.length > 1 ? 's' : ''} for 10 minutes` : 'Pick seats to continue'}
                  onPress={doHold}
                />
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: S.sm }}>
                  <TextInput
                    value={promo}
                    onChangeText={(t) => setPromo(t.toUpperCase())}
                    placeholder="Offer code (try WELCOME10)"
                    placeholderTextColor={C.muted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    accessibilityLabel="Offer code"
                    style={styles.promo}
                    onSubmitEditing={doPromo}
                  />
                  <Button title="Apply" kind="ghost" busy={busy === 'promo'} onPress={doPromo} style={{ paddingHorizontal: S.lg }} />
                </View>
                {quote ? (
                  <View testID="quote" style={{ gap: 4 }}>
                    <View style={styles.line}><T>Tickets</T><T>{rupees(quote.seats)}</T></View>
                    <View style={styles.line}><T variant="small">Convenience fee</T><T variant="small">{rupees(quote.fees)}</T></View>
                    <View style={styles.line}><T variant="small">GST on fee (18%)</T><T variant="small">{rupees(quote.tax)}</T></View>
                    {quote.discount > 0 && <View style={styles.line}><T style={{ color: C.ok }}>Offer {applied}</T><T style={{ color: C.ok }}>−{rupees(quote.discount)}</T></View>}
                    <View style={[styles.line, { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }]}><T variant="heading">Total</T><T variant="heading">{rupees(quote.total)}</T></View>
                  </View>
                ) : (
                  <ActivityIndicator color={C.brand} />
                )}
                {!payments && <T variant="small">Online payment isn't switched on yet: confirming books the seats without charging you.</T>}
                <Button
                  testID="confirm-booking"
                  busy={busy === 'confirm'}
                  disabled={!quote || !!busy}
                  title={needsPayment && quote ? `Pay ${rupees(quote.total)}` : 'Confirm booking'}
                  onPress={doConfirm}
                />
                {needsPayment && <T variant="small" style={{ textAlign: 'center' }}>Secure payment by Razorpay: UPI, cards, netbanking and wallets.</T>}
                <Button title="Change seats" kind="ghost" busy={busy === 'release'} disabled={!!busy && busy !== 'release'} onPress={doRelease} />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: S.xl, backgroundColor: C.ink },
  sheet: { backgroundColor: C.paper, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, marginTop: -R.xl },
  timer: { backgroundColor: C.brandSoft, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: 6 },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: S.sm, borderBottomWidth: 1, borderBottomColor: C.line },
  mini: { borderWidth: 1, borderColor: C.line, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: C.card },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  promo: { flex: 1, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: S.lg, fontSize: 15, color: C.ink, minHeight: 48 },
});
