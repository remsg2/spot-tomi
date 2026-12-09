/**
 * Partage d'un sticker en story (image 1080×1920) : réservé à son auteur et aux
 * admins, et seulement une fois publié (un lien vers un sticker masqué ou en
 * attente ne mènerait nulle part). Les autres visiteurs partagent le lien.
 */
export function canShareStory(
  viewer: { id: string | null; role: string | null },
  spot: { authorId: string; status: string },
): boolean {
  if (spot.status !== "published" || !viewer.id) return false;
  return viewer.id === spot.authorId || viewer.role === "admin";
}

export type StoryTheme = "light" | "dark";

export function toStoryTheme(value: string | null | undefined): StoryTheme {
  return value === "dark" ? "dark" : "light";
}

/** Nom du fichier partagé : « spot-tomi-le-lampadaire-du-canal.png ». */
export function storyFileName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return `spot-tomi${slug ? `-${slug}` : ""}.png`;
}

/**
 * Carré à découper dans la photo, centré au plus près du sticker (focus de 0 à 1)
 * sans sortir de l'image. Sans focus : le centre.
 */
export function squareCrop(
  width: number,
  height: number,
  focus: { x: number; y: number } | null,
): { left: number; top: number; size: number } {
  const size = Math.max(1, Math.min(width, height));
  const fx = focus?.x ?? 0.5;
  const fy = focus?.y ?? 0.5;
  const clamp = (value: number, max: number) => Math.min(Math.max(0, Math.round(value)), Math.max(0, max));
  return {
    left: clamp(fx * width - size / 2, width - size),
    top: clamp(fy * height - size / 2, height - size),
    size,
  };
}

/** Taille du nom du spot sur la story : plus petite pour les noms longs. */
export function storyNameSize(name: string): number {
  const length = [...name].length;
  if (length <= 18) return 76;
  if (length <= 32) return 64;
  return 54;
}
