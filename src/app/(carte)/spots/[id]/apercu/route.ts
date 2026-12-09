import { isSpotId } from "@/components/shell/routes";
import { renderLinkPreview } from "@/lib/share/images";
import { getSpotPageData } from "@/lib/spots/server";

/**
 * Aperçu de lien (Open Graph, 1200×630) d'un sticker publié : ce qu'affichent
 * WhatsApp, iMessage, X ou Discord quand on colle le lien de sa fiche.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new Response("Image introuvable", { status: 404 });
  if (!isSpotId(id)) return notFound();

  const spot = await getSpotPageData(id.toLowerCase()).catch(() => null);
  if (!spot || spot.status !== "published") return notFound();

  return renderLinkPreview(spot, "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800");
}
