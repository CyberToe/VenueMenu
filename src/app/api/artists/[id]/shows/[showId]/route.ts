import { deleteShow } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function DELETE(request: Request, context: { params: Promise<{ id: string; showId: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id, showId } = await context.params;
    await deleteShow("artist", id, showId, viewer.sub);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
