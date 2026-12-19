import { addShow } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    const body = await readJson(request);
    const showId = await addShow({
      viewerSub: viewer.sub,
      from: "artist",
      artistId: id,
      venueId: typeof body.venueId === "string" ? body.venueId : undefined,
      newVenueName: String(body.newVenueName ?? ""),
      newVenueAddress: String(body.newVenueAddress ?? ""),
      showDate: String(body.showDate ?? ""),
      startTime: String(body.startTime ?? ""),
    });
    return json({ id: showId }, 201);
  } catch (error) {
    return fail(error);
  }
}
