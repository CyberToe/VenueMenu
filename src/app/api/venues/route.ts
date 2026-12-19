import { createVenue, listVenues, similarVenues } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const similar = params.get("similar");
    if (similar) {
      const matches = await similarVenues(similar, params.get("address") ?? "");
      return json({
        matches: matches.map((venue) => ({
          id: venue.id,
          name: venue.name,
          address: venue.address,
          claimed: Boolean(venue.claimed_by),
        })),
      });
    }
    const venues = await listVenues();
    return json({
      venues: venues.map((venue) => ({
        id: venue.id,
        name: venue.name,
        address: venue.address,
        claimed: Boolean(venue.claimed_by),
        hasPicture: Boolean(venue.has_upload || venue.picture_url),
        located: venue.lat !== null && venue.lng !== null,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const body = await readJson(request);
    const created = await createVenue({
      name: String(body.name ?? ""),
      address: String(body.address ?? ""),
      viewerSub: viewer.sub,
      claim: true,
      confirmDifferent: body.confirmDifferent === true,
    });
    return json(created, 201);
  } catch (error) {
    return fail(error);
  }
}
