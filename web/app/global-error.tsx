"use client";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f6f4ef", color: "#0f1424", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <div style={{ textAlign: "center", padding: 24, maxWidth: 480 }}>
          <h1 style={{ fontSize: 28, margin: 0 }}>Grandstand is having a moment</h1>
          <p style={{ color: "#5b6070" }}>Please try again. Your bookings are safe.</p>
          {error.digest && <p style={{ fontSize: 12, color: "#5b6070" }}>Reference: {error.digest}</p>}
          <button type="button" onClick={() => retry()} style={{ marginTop: 16, padding: "10px 20px", borderRadius: 999, border: 0, background: "#5b3df5", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
