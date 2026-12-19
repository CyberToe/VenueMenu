import { sampleAudio } from "@/lib/catalog";
import { fail, json } from "@/lib/http";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const sample = await sampleAudio(id);
    if (!sample) return json({ error: "Sample not found." }, 404);
    if (sample.kind === "url" && sample.source_url) {
      return Response.redirect(sample.source_url, 302);
    }
    if (!sample.audio || !sample.mime) return json({ error: "Sample audio is missing." }, 404);
    const bytes = sample.audio instanceof Uint8Array ? sample.audio : new Uint8Array(sample.audio);
    return new Response(Buffer.from(bytes), {
      headers: {
        "content-type": sample.mime,
        "cache-control": "private, max-age=60",
        "content-length": String(bytes.byteLength),
      },
    });
  } catch (error) {
    return fail(error);
  }
}
