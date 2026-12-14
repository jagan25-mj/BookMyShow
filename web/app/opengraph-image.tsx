import { ImageResponse } from "next/og";

export const alt = "Grandstand: see your seat before you book it";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #0f1424 0%, #2a1d7a 60%, #5b3df5 100%)", color: "white", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: "#ffb020", color: "#0f1424", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48, fontWeight: 900 }}>G</div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>Grandstand</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>Sit in your seat</div>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, color: "#ffb020" }}>before you book it.</div>
          <div style={{ fontSize: 32, marginTop: 24, color: "rgba(255,255,255,0.8)" }}>Movies, matches and concerts with a 3D view from every seat.</div>
        </div>
      </div>
    ),
    size,
  );
}
