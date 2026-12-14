"use client";

import { useEffect, useState } from "react";

interface Props {
  appStoreUrl: string;
  playStoreUrl: string;
  name: string;
}

const KEY = "gs-app-banner-closed";

/**
 * A slim "Get the app" bar for phone visitors, for the store that fits their phone. Hidden
 * until that store listing exists, after it's closed (for 30 days), and inside the app's own
 * web views. iPhones with IOS_APP_ID set get Safari's built-in banner instead.
 */
export function AppBanner({ appStoreUrl, playStoreUrl, name }: Props) {
  const [store, setStore] = useState<{ url: string; label: string } | null>(null);
  useEffect(() => {
    const ua = navigator.userAgent;
    const closedAt = Number(localStorage.getItem(KEY) ?? 0);
    if (Date.now() - closedAt < 30 * 86_400_000) return;
    if ("ReactNativeWebView" in window) return;
    const ios = /iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS/.test(ua);
    const iosOther = /iPhone|iPad|iPod/.test(ua);
    const android = /Android/.test(ua);
    // Safari shows Apple's own banner when the page has the apple-itunes-app tag.
    const safariBanner = ios && !!document.querySelector('meta[name="apple-itunes-app"]');
    const pick = android && playStoreUrl ? { url: playStoreUrl, label: "Google Play" } : iosOther && appStoreUrl && !safariBanner ? { url: appStoreUrl, label: "App Store" } : null;
    // Reading the browser has to wait for the page to load in it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (pick) setStore(pick);
  }, [appStoreUrl, playStoreUrl]);
  if (!store) return null;
  return (
    <div className="flex items-center gap-3 border-b border-line bg-card px-4 py-2.5 text-sm sm:hidden" role="region" aria-label="Get the app" data-testid="app-banner">
      <button
        type="button"
        aria-label="Close"
        className="text-lg leading-none text-muted"
        onClick={() => {
          localStorage.setItem(KEY, String(Date.now()));
          setStore(null);
        }}>
        ×
      </button>
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand font-display font-black text-white">{name.slice(0, 1)}</span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block font-semibold">{name} app</span>
        <span className="block text-xs text-muted">Tickets that work offline · {store.label}</span>
      </span>
      <a href={store.url} className="btn-primary px-4 py-1.5" rel="noopener">Get</a>
    </div>
  );
}
