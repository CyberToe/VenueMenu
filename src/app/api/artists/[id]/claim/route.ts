import { claimArtist } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    await claimArtist(id, viewer.sub);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
