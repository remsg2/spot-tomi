import { describe, expect, it } from "vitest";
import { canShareStory, squareCrop, storyFileName, storyNameSize, toStoryTheme } from "./access";

const spot = { authorId: "auteur", status: "published" };

describe("canShareStory", () => {
  it("autorise l'auteur et les admins sur un sticker publié", () => {
    expect(canShareStory({ id: "auteur", role: "user" }, spot)).toBe(true);
    expect(canShareStory({ id: "admin", role: "admin" }, spot)).toBe(true);
  });

  it("refuse les autres membres, les modérateurs et les visiteurs", () => {
    expect(canShareStory({ id: "autre", role: "user" }, spot)).toBe(false);
    expect(canShareStory({ id: "modo", role: "moderator" }, spot)).toBe(false);
    expect(canShareStory({ id: null, role: null }, spot)).toBe(false);
  });

  it("refuse un sticker qui n'est pas publié, même à son auteur", () => {
    expect(canShareStory({ id: "auteur", role: "user" }, { ...spot, status: "pending_review" })).toBe(false);
    expect(canShareStory({ id: "admin", role: "admin" }, { ...spot, status: "hidden" })).toBe(false);
  });
});

describe("toStoryTheme", () => {
  it("vaut clair sauf demande explicite du sombre", () => {
    expect(toStoryTheme("dark")).toBe("dark");
    expect(toStoryTheme("light")).toBe("light");
    expect(toStoryTheme(null)).toBe("light");
    expect(toStoryTheme("<script>")).toBe("light");
  });
});

describe("storyFileName", () => {
  it("donne un nom de fichier sans accents ni espaces", () => {
    expect(storyFileName("Le lampadaire du Canal Saint-Martin !")).toBe("spot-tomi-le-lampadaire-du-canal-saint-martin.png");
    expect(storyFileName("Été à Kraków")).toBe("spot-tomi-ete-a-krakow.png");
    expect(storyFileName("東京")).toBe("spot-tomi.png");
  });

  it("coupe les noms trop longs", () => {
    expect(storyFileName("a ".repeat(80)).length).toBeLessThanOrEqual("spot-tomi-.png".length + 48);
  });
});

describe("squareCrop", () => {
  it("centre le carré sur la photo sans repère", () => {
    expect(squareCrop(4000, 3000, null)).toEqual({ left: 500, top: 0, size: 3000 });
    expect(squareCrop(3000, 4000, null)).toEqual({ left: 0, top: 500, size: 3000 });
  });

  it("suit le sticker sans sortir de la photo", () => {
    expect(squareCrop(4000, 3000, { x: 0.3, y: 0.5 })).toEqual({ left: 0, top: 0, size: 3000 });
    expect(squareCrop(4000, 3000, { x: 0.95, y: 0.5 })).toEqual({ left: 1000, top: 0, size: 3000 });
    expect(squareCrop(4000, 3000, { x: 0.6, y: 0.5 })).toEqual({ left: 900, top: 0, size: 3000 });
  });
});

describe("storyNameSize", () => {
  it("réduit la taille des noms longs", () => {
    expect(storyNameSize("Pont Neuf")).toBeGreaterThan(storyNameSize("Le lampadaire du canal Saint-Martin"));
  });
});
