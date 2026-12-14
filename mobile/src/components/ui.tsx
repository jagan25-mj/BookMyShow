import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { C, R, S } from '@/lib/theme';

export function T({ children, style, variant = 'body', numberOfLines, selectable, onPress }: {
  children: ReactNode;
  onPress?(): void;
  style?: StyleProp<TextStyle>;
  variant?: 'display' | 'title' | 'heading' | 'body' | 'small' | 'eyebrow' | 'mono';
  numberOfLines?: number;
  selectable?: boolean;
}) {
  return (
    <Text style={[styles[variant], style]} numberOfLines={numberOfLines} selectable={selectable} onPress={onPress} accessibilityRole={onPress ? 'link' : undefined} maxFontSizeMultiplier={1.6}>
      {children}
    </Text>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, style, testID, accessibilityHint }: {
  title: string;
  onPress(): void;
  kind?: 'primary' | 'ghost' | 'dark' | 'danger';
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityHint?: string;
}) {
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={() => {
        if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.btn, btnKinds[kind], pressed && !off && { opacity: 0.85 }, off && { opacity: 0.5 }, style]}>
      {busy ? (
        <ActivityIndicator color={kind === 'ghost' ? C.ink : C.white} />
      ) : (
        <Text style={[styles.btnText, { color: kind === 'ghost' ? C.ink : C.white }]} maxFontSizeMultiplier={1.4}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, testID }: { label: string; active?: boolean; onPress(): void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[styles.chip, active && { backgroundColor: C.ink, borderColor: C.ink }]}>
      <Text style={[styles.chipText, active && { color: C.white }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      <T variant="small" style={{ fontWeight: '600', color: C.ink }}>{label}</T>
      <TextInput placeholderTextColor={C.muted} accessibilityLabel={label} style={[styles.field, style]} {...rest} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={C.brand} size="large" />
      <T variant="small" style={{ marginTop: S.md }}>{label}</T>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?(): void }) {
  return (
    <View style={styles.center}>
      <T variant="heading" style={{ textAlign: 'center' }}>Something's not right</T>
      <T style={{ textAlign: 'center', marginTop: S.sm, color: C.muted }}>{message}</T>
      {onRetry && <Button title="Try again" kind="ghost" onPress={onRetry} style={{ marginTop: S.lg, alignSelf: 'center', paddingHorizontal: S.xl }} />}
    </View>
  );
}

export function Notice({ text, tone = 'info' }: { text: string; tone?: 'info' | 'error' | 'ok' }) {
  const bg = tone === 'error' ? '#c2362f1a' : tone === 'ok' ? '#1f9d551a' : '#ffb02033';
  const fg = tone === 'error' ? C.bad : C.ink;
  return (
    <View style={{ backgroundColor: bg, borderRadius: R.sm, paddingHorizontal: S.md, paddingVertical: S.sm }} accessibilityRole={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite">
      <T variant="small" style={{ color: fg }}>{text}</T>
    </View>
  );
}

const btnKinds = StyleSheet.create({
  primary: { backgroundColor: C.brand },
  dark: { backgroundColor: C.ink },
  danger: { backgroundColor: C.bad },
  ghost: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
});

const styles = StyleSheet.create({
  display: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '700', color: C.ink },
  body: { fontSize: 15, color: C.ink, lineHeight: 21 },
  small: { fontSize: 13, color: C.muted, lineHeight: 18 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase', color: C.muted },
  mono: { fontSize: 12, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), color: C.ink },
  btn: { minHeight: 50, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.lg },
  btnText: { fontSize: 16, fontWeight: '700' },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 13, fontWeight: '600', color: C.ink },
  field: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: R.md, paddingHorizontal: S.lg, paddingVertical: 14, fontSize: 16, color: C.ink },
  card: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xl },
});
