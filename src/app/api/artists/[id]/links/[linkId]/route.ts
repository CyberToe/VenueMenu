import { deleteArtistMedia } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function DELETE(request: Request, context: { params: Promise<{ id: string; linkId: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id, linkId } = await context.params;
    await deleteArtistMedia("listen_links", id, linkId, viewer.sub);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
