import { getVenue, updateVenue } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { canEdit, optionalViewer, requiredViewer } from "@/lib/viewer";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const detail = await getVenue(id);
    if (!detail) return json({ error: "Venue not found." }, 404);
    const viewer = await optionalViewer(request);
    return json({
      ...detail,
      venue: {
        id: detail.venue.id,
        name: detail.venue.name,
        address: detail.venue.address,
        geocode_label: detail.venue.geocode_label,
        hasPicture: Boolean(detail.venue.has_upload || detail.venue.picture_url),
        pictureUrl: detail.venue.picture_url,
        claimed: Boolean(detail.venue.claimed_by),
        mine: Boolean(viewer && detail.venue.claimed_by === viewer.sub),
        canEdit: canEdit(detail.venue.claimed_by, viewer?.sub ?? null),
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
    await updateVenue(id, viewer.sub, String(body.name ?? ""), String(body.address ?? ""));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
