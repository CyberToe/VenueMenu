import { deleteVenuePhoto, venuePhoto } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function GET(_request: Request, context: { params: Promise<{ id: string; photoId: string }> }) {
  try {
    const { id, photoId } = await context.params;
    const photo = await venuePhoto(id, photoId);
    if (!photo) return json({ error: "Photo not found." }, 404);
    const bytes = photo.image instanceof Uint8Array ? photo.image : new Uint8Array(photo.image);
    return new Response(Buffer.from(bytes), {
      headers: {
        "content-type": photo.mime,
        "cache-control": "public, max-age=31536000, immutable",
        "content-length": String(bytes.byteLength),
      },
    });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; photoId: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id, photoId } = await context.params;
    await deleteVenuePhoto(id, photoId, viewer.sub);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
