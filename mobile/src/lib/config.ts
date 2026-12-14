import Constants from 'expo-constants';

/**
 * Where the app's server lives. Set EXPO_PUBLIC_API_URL at build time (or `extra.apiUrl` in
 * app.json) to point a client's build at their own deployment.
 */
const fromEnv = process.env.EXPO_PUBLIC_API_URL;
const fromConfig = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;

export const API_URL = (fromEnv || fromConfig || 'https://grandstand-82jz.onrender.com').replace(/\/+$/, '');
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
export const APP_NAME = Constants.expoConfig?.name ?? 'Grandstand';

/** How often the seat map asks for seats others took, while it is on screen. */
export const SEAT_POLL_MS = 4000;
