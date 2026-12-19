import { addSample } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    let upload: { bytes: Uint8Array; name: string } | undefined;
    if (file instanceof File && file.size > 0) {
      upload = { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name };
    }
    const sampleId = await addSample({
      artistId: id,
      viewerSub: viewer.sub,
      title: String(form.get("title") ?? ""),
      license: form.get("license") === "yes",
      file: upload,
      sourceUrl: String(form.get("sourceUrl") ?? ""),
    });
    return json({ id: sampleId }, 201);
  } catch (error) {
    return fail(error);
  }
}
