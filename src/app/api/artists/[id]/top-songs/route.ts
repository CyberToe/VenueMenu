import { setTopSongs } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const body = await readJson(request);
    await setTopSongs(id, viewer.sub, [String(body.first ?? ""), String(body.second ?? "")]);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
