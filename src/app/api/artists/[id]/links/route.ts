import { addListenLink } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const body = await readJson(request);
    await addListenLink(id, viewer.sub, String(body.platform ?? ""), String(body.url ?? ""));
    return json({ ok: true }, 201);
  } catch (error) {
    return fail(error);
  }
}
