import { ImageResponse } from "next/og";
import { firm } from "@/config/firm";

export const alt = "Practice mark and name";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#14213D",
          color: "#FAF6EE",
          padding: "72px",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", maxWidth: "760px" }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05 }}>{firm.name}</div>
          {firm.tagline ? (
            <div style={{ fontSize: 28, color: "#E0A526", marginTop: 20 }}>{firm.tagline}</div>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          <div style={{ width: 42, height: 180, background: "#E0A526" }} />
          <div style={{ width: 42, height: 180, background: "#C4532D" }} />
          <div style={{ width: 42, height: 180, background: "#2E7D4F" }} />
          <div style={{ width: 42, height: 180, background: "#FAF6EE" }} />
        </div>
      </div>
    ),
    { ...size },
  );
}
