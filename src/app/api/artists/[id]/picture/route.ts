import { artistPicture, setArtistPicture } from "@/lib/catalog";
import { fail, json } from "@/lib/http";
import { stockPrint } from "@/lib/poster";
import { requiredViewer } from "@/lib/viewer";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const picture = await artistPicture(id);
    if (!picture) return json({ error: "Artist not found." }, 404);
    if (picture.picture_url) return Response.redirect(picture.picture_url, 302);
    if (!picture.picture || !picture.picture_mime) return json({ error: "This artist has no picture." }, 404);
    const bytes = picture.picture instanceof Uint8Array ? picture.picture : new Uint8Array(picture.picture);
    const print = stockPrint(bytes);
    if (print) return Response.redirect(new URL(`/prints/${print}.webp`, _request.url), 302);
    return new Response(Buffer.from(bytes), {
      headers: {
        "content-type": picture.picture_mime,
        "cache-control": "private, no-cache",
        "content-length": String(bytes.byteLength),
      },
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    let upload: { bytes: Uint8Array } | undefined;
    if (file instanceof File && file.size > 0) {
      upload = { bytes: new Uint8Array(await file.arrayBuffer()) };
    }
    await setArtistPicture({
      artistId: id,
      viewerSub: viewer.sub,
      file: upload,
      sourceUrl: String(form.get("sourceUrl") ?? ""),
    });
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
