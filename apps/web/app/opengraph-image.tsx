import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { decompress } from "wawoff2";
import { colors } from "@accounts/brand";
import { firm } from "@/config/firm";
import { staticFontFromVariable } from "@/lib/sfnt";

export const alt = "Practice identity and commitment";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const runtime = "nodejs";

const serifFamily = "Source Serif 4";

export default async function OpenGraphImage() {
  const [svg, woff] = await Promise.all([
    readFile(path.join(process.cwd(), "public/brand/mark-white.svg")),
    readFile(path.join(process.cwd(), "../../packages/brand/fonts/source-serif-4-latin.woff2")),
  ]);
  const mark = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  const serif = staticFontFromVariable(await decompress(woff));
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: colors.burgundy, color: colors.ivory, padding: "64px", flexDirection: "column", justifyContent: "space-between", fontFamily: serifFamily }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 54, lineHeight: 1.1 }}>{firm.name}</div>
          <div style={{ fontSize: 18, color: "#DDC49A", marginTop: 20, letterSpacing: 3 }}>{firm.tagline}</div>
        </div>
        {/* The mark is supplied as an inline vector for the image renderer. */}
        <img alt="" src={mark} width={240} height={180} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid #9D5D6F", paddingTop: 38 }}>
        <div style={{ fontSize: 64, lineHeight: 1.1 }}>Good numbers. Sound decisions.</div>
        <div style={{ fontSize: 21, marginTop: 22, color: "#E3D5D0" }}>{`${firm.address.locality}, ${firm.address.country} · Financial expertise. Personal attention.`}</div>
      </div>
    </div>,
    { ...size, fonts: [{ name: serifFamily, data: serif, weight: 400, style: "normal" }] },
  );
}
