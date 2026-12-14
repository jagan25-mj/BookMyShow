import { Link, router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Button, Field, Notice, T } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { API_URL } from '@/lib/config';
import { C, S } from '@/lib/theme';

export default function SignUp() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) return setError('Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email.');
    if (password.length < 8) return setError('Use a password of at least 8 characters.');
    setBusy(true);
    setError(null);
    try {
      await signUp(name, email, password);
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create your account.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: S.xl, gap: S.lg }} keyboardShouldPersistTaps="handled">
        <T variant="title">Create your account</T>
        <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" testID="name" />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" testID="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" testID="password" />
        <T variant="small">
          Passwords need at least 8 characters. By creating an account you agree to the{' '}
          <T variant="small" style={{ color: C.brand, fontWeight: '700' }} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/terms`).catch(() => {})}>terms</T>
          {' '}and{' '}
          <T variant="small" style={{ color: C.brand, fontWeight: '700' }} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/privacy`).catch(() => {})}>privacy policy</T>.
        </T>
        {error && <Notice tone="error" text={error} />}
        <Button title="Create account" busy={busy} onPress={submit} testID="sign-up" />
        <Link href="/sign-in" replace style={{ textAlign: 'center', color: C.brand, fontWeight: '700', padding: S.sm }}>Already have an account? Sign in</Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
