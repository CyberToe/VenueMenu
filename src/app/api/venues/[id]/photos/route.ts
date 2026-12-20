import { addVenuePhoto, CatalogError } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new CatalogError(400, "Choose a photo to upload.");
    const photoId = await addVenuePhoto(id, viewer.sub, new Uint8Array(await file.arrayBuffer()), String(form.get("caption") ?? ""));
    return json({ id: photoId }, 201);
  } catch (error) {
    return fail(error);
  }
}
