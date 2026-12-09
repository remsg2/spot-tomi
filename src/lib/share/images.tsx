import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { isDemoPhoto } from "@/components/spot/spot-sheet";
import { tm } from "@/i18n/map.fr";
import { shareFr as ts } from "@/i18n/share.fr";
import { formatPoints } from "@/lib/design/points";
import { stickerSvg } from "@/lib/icons/app-icon";
import type { SpotPageData } from "@/lib/spots/server";
import { squareCrop, storyNameSize, type StoryTheme } from "./access";

/**
 * Images de partage d'un sticker (maquette « Polaroid ») :
 * - la story 1080×1920, en clair (fond couleur de l'édition) ou en sombre ;
 * - l'aperçu de lien 1200×630 (Open Graph : WhatsApp, iMessage, X, Discord…).
 *
 * Satori ne lit ni le WebP ni next/font : la photo passe par sharp (carré
 * centré sur le sticker, JPEG) et les polices sont des .woff du dépôt
 * (src/assets/fonts, joints aux fonctions par next.config.ts).
 */

const INK = "#111111";
const PAPER = "#F3F1EB";
const NIGHT = "#121212";

type Font = { name: string; data: ArrayBuffer; weight: 400 | 600 | 800; style: "normal" };

let assets: Promise<{ fonts: Font[]; tomi: string; head: string }> | null = null;

function loadAssets() {
  if (!assets) {
    const file = (path: string) => readFile(join(process.cwd(), path));
    assets = Promise.all([
      file("src/assets/fonts/archivo-black-latin-400-normal.woff"),
      file("src/assets/fonts/inter-latin-600-normal.woff"),
      file("src/assets/fonts/inter-latin-800-normal.woff"),
      file("public/tomi/tomi.png"),
      file("public/tomi/tomi-head.png"),
    ])
      .then(([display, inter600, inter800, tomi, head]) => ({
        fonts: [
          { name: "Archivo Black", data: toArrayBuffer(display), weight: 400 as const, style: "normal" as const },
          { name: "Inter", data: toArrayBuffer(inter600), weight: 600 as const, style: "normal" as const },
          { name: "Inter", data: toArrayBuffer(inter800), weight: 800 as const, style: "normal" as const },
        ],
        tomi: `data:image/png;base64,${tomi.toString("base64")}`,
        head: head.toString("base64"),
      }))
      .catch((error: unknown) => {
        assets = null;
        throw error;
      });
  }
  return assets;
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
}

/** Photo du sticker en carré JPEG (data URI), ou null si elle est illisible. */
async function squarePhoto(spot: SpotPageData, size: number): Promise<string | null> {
  try {
    let input: Buffer;
    let focus = spot.focus;
    if (isDemoPhoto(spot.photoUrl)) {
      // Stickers de démo : pas de photo, le visuel officiel de l'édition.
      if (!spot.editionVisualUrl?.startsWith("/")) return null;
      input = await readFile(join(process.cwd(), "public", spot.editionVisualUrl));
      focus = null;
    } else {
      const response = await fetch(spot.photoUrl, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) return null;
      input = Buffer.from(await response.arrayBuffer());
    }
    const image = sharp(input).rotate();
    const { width, height } = await image.metadata();
    if (!width || !height) return null;
    const crop = squareCrop(width, height, focus);
    const jpeg = await image
      .extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size })
      .resize(size, size)
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return null;
  }
}

function sticker(color: string, head: string, size: number) {
  const svg = stickerSvg({ size, color, art: head, radius: Math.round(size * 0.22), inset: 0 });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Cadre de la photo : la photo, ou le sticker en grand si elle manque. */
function Photo({ src, size, color, head, radius }: { src: string | null; size: number; color: string; head: string; radius: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    return <img src={src} width={size} height={size} style={{ borderRadius: radius }} />;
  }
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: radius, background: "#E2DFD6", alignItems: "center", justifyContent: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={sticker(color, head, Math.round(size * 0.5))} width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} style={{ transform: "rotate(-6deg)" }} />
    </div>
  );
}

function Logo({ color, head, size, ink }: { color: string; head: string; size: number; ink: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.3 }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={sticker(color, head, size)} width={size} height={size} style={{ transform: "rotate(-5deg)" }} />
      <span style={{ fontFamily: "Archivo Black", fontSize: size * 0.66, color: ink }}>{ts.image.brand}</span>
    </div>
  );
}

const cacheHeaders = (cacheControl: string) => ({ "cache-control": cacheControl });

/** Story 1080×1920 (maquette A « Polaroid »). */
export async function renderStory(spot: SpotPageData, theme: StoryTheme, cacheControl: string): Promise<ImageResponse> {
  const [{ fonts, tomi, head }, photo] = await Promise.all([loadAssets(), squarePhoto(spot, 756)]);
  const dark = theme === "dark";
  const ink = dark ? PAPER : INK;
  const place = tm.spot.place(spot.city, spot.countryName);
  const nameSize = storyNameSize(spot.name);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", background: dark ? NIGHT : spot.color, fontFamily: "Inter" }}>
        {/* La carte « polaroid », inclinée, avec Tomi qui dépasse. */}
        <div
          style={{
            position: "absolute",
            left: 119,
            top: 380,
            width: 842,
            display: "flex",
            flexDirection: "column",
            padding: "43px 43px 56px",
            borderRadius: 32,
            background: dark ? NIGHT : PAPER,
            border: dark ? `6px solid ${spot.color}` : "none",
            boxShadow: "0 32px 64px rgba(0,0,0,0.28)",
            transform: "rotate(-3deg)",
          }}
        >
          <Photo src={photo} size={dark ? 744 : 756} color={spot.color} head={head} radius={16} />
          <div style={{ display: "flex", flexDirection: "column", marginTop: 40, gap: 10 }}>
            <div style={{ display: "flex", fontFamily: "Archivo Black", fontSize: nameSize, lineHeight: 1.05, color: ink, maxHeight: nameSize * 1.05 * 2, overflow: "hidden" }}>
              {spot.name}
            </div>
            {place && <div style={{ display: "flex", fontSize: 44, fontWeight: 600, color: dark ? "#BDBCB6" : "#5C5B57" }}>{place}</div>}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={tomi} width={520} height={528} style={{ position: "absolute", right: -70, top: -290, transform: "rotate(6deg)" }} />
        </div>

        <div style={{ position: "absolute", left: 86, right: 86, bottom: 230, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 22 }}>
            <div style={{ display: "flex", fontFamily: "Archivo Black", fontSize: 58, padding: "14px 44px", borderRadius: 999, background: dark ? PAPER : INK, color: dark ? INK : "#FFFFFF" }}>
              {ts.image.points(formatPoints(spot.points))}
            </div>
            {spot.authorUsername && <div style={{ display: "flex", fontSize: 40, fontWeight: 800, color: ink }}>{ts.image.by(spot.authorUsername)}</div>}
          </div>
          <Logo color={dark ? spot.color : "#FFFFFF"} head={head} size={72} ink={ink} />
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts, headers: cacheHeaders(cacheControl) },
  );
}

/** Aperçu de lien 1200×630, de la même famille que la story. */
export async function renderLinkPreview(spot: SpotPageData, cacheControl: string): Promise<ImageResponse> {
  const [{ fonts, tomi, head }, photo] = await Promise.all([loadAssets(), squarePhoto(spot, 500)]);
  const place = tm.spot.place(spot.city, spot.countryName);
  const nameSize = Math.round(storyNameSize(spot.name) * 0.92);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", background: spot.color, fontFamily: "Inter", color: INK }}>
        <div style={{ position: "absolute", left: 72, top: 70, width: 560, display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontFamily: "Archivo Black", fontSize: nameSize, lineHeight: 1.05, maxHeight: nameSize * 1.05 * 3, overflow: "hidden" }}>
            {spot.name}
          </div>
          {place && <div style={{ display: "flex", fontSize: 32, fontWeight: 600 }}>{place}</div>}
          {spot.authorUsername && <div style={{ display: "flex", fontSize: 28, fontWeight: 600, opacity: 0.75 }}>{ts.image.by(spot.authorUsername)}</div>}
        </div>
        <div style={{ position: "absolute", left: 72, bottom: 64, display: "flex", fontFamily: "Archivo Black", fontSize: 42, padding: "10px 32px", borderRadius: 999, background: INK, color: "#FFFFFF" }}>
          {ts.image.points(formatPoints(spot.points))}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={tomi} width={250} height={254} style={{ position: "absolute", left: 400, bottom: -24 }} />
        <div style={{ position: "absolute", right: 70, top: 50, display: "flex", padding: 16, borderRadius: 22, background: PAPER, boxShadow: "0 18px 36px rgba(0,0,0,0.28)", transform: "rotate(3deg)" }}>
          <Photo src={photo} size={498} color={spot.color} head={head} radius={10} />
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts, headers: cacheHeaders(cacheControl) },
  );
}
