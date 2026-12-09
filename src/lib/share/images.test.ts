import { writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { SpotPageData } from "@/lib/spots/server";
import { renderLinkPreview, renderStory } from "./images";

/** Sticker de démo : sa « photo » est le visuel de l'édition (public/editions), sans réseau. */
const spot = {
  id: "00000000-0000-4000-8000-000000000001",
  authorId: "auteur",
  authorUsername: "julie_spot",
  name: "Le lampadaire du canal",
  city: "Lyon",
  countryName: "France",
  color: "#C57CB3",
  year: 2026,
  points: 120,
  status: "published",
  photoUrl: "https://exemple.supabase.co/storage/v1/object/public/spot-photos/auteur/demo-00000000-0000-4000-8000-000000000001.webp",
  editionVisualUrl: "/editions/2026.webp",
  focus: null,
} as unknown as SpotPageData;

function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

async function render(response: Response, file: string) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  // SHARE_PREVIEW_DIR=/tmp/x npm test : écrit les images pour les regarder.
  if (process.env.SHARE_PREVIEW_DIR) await writeFile(`${process.env.SHARE_PREVIEW_DIR}/${file}`, bytes);
  return bytes;
}

describe("images de partage", () => {
  it("rend la story en 1080×1920, en clair et en sombre", { timeout: 30_000 }, async () => {
    for (const theme of ["light", "dark"] as const) {
      const response = await renderStory(spot, theme, "private, max-age=600");
      expect(response.headers.get("content-type")).toBe("image/png");
      expect(response.headers.get("cache-control")).toBe("private, max-age=600");
      expect(pngSize(await render(response, `story-${theme}.png`))).toEqual({ width: 1080, height: 1920 });
    }
  });

  it("rend l'aperçu de lien en 1200×630", { timeout: 30_000 }, async () => {
    const response = await renderLinkPreview({ ...spot, name: "Le très long nom d'un lampadaire au bord du canal" }, "public, max-age=60");
    expect(pngSize(await render(response, "apercu.png"))).toEqual({ width: 1200, height: 630 });
  });
});
