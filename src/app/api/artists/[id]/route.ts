import { getArtist, updateArtist } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { canEdit, optionalViewer, requiredViewer } from "@/lib/viewer";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const detail = await getArtist(id);
    if (!detail) return json({ error: "Artist not found." }, 404);
    const viewer = await optionalViewer(request);
    return json({
      ...detail,
      artist: {
        id: detail.artist.id,
        name: detail.artist.name,
        bio: detail.artist.bio,
        hasPicture: Boolean(detail.artist.has_upload || detail.artist.picture_url),
        pictureUrl: detail.artist.picture_url,
        claimed: Boolean(detail.artist.claimed_by),
        mine: Boolean(viewer && detail.artist.claimed_by === viewer.sub),
        canEdit: canEdit(detail.artist.claimed_by, viewer?.sub ?? null),
      },
    });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const body = await readJson(request);
    await updateArtist(id, viewer.sub, String(body.name ?? ""), String(body.bio ?? ""));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
