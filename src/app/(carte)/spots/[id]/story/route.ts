import { isSpotId } from "@/components/shell/routes";
import { canShareStory, storyFileName, toStoryTheme } from "@/lib/share/access";
import { renderStory } from "@/lib/share/images";
import { getSpotPageData, getViewer } from "@/lib/spots/server";

/**
 * Image de story (1080×1920) d'un sticker publié, pour son auteur ou un admin.
 * ?theme=dark pour la version sombre. Les autres reçoivent un 404, comme pour
 * un sticker qui n'existe pas.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new Response("Image introuvable", { status: 404 });
  if (!isSpotId(id)) return notFound();

  const [spot, { user, profile }] = await Promise.all([
    getSpotPageData(id.toLowerCase()).catch(() => null),
    getViewer(),
  ]);
  if (!spot || !canShareStory({ id: user?.id ?? null, role: profile?.role ?? null }, spot)) return notFound();

  const theme = toStoryTheme(new URL(request.url).searchParams.get("theme"));
  const image = await renderStory(spot, theme, "private, max-age=600");
  image.headers.set("content-disposition", `inline; filename="${storyFileName(spot.name)}"`);
  return image;
}
