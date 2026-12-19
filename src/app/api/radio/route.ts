import { radioShows } from "@/lib/catalog";
import { fail, json } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const lat = Number(params.get("lat"));
    const lng = Number(params.get("lng"));
    const radiusKm = Number(params.get("radiusKm") ?? "40");
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return json({ error: "Choose a location first." }, 400);
    }
    if (!Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > 250) {
      return json({ error: "Radius must be between 1 and 250 km." }, 400);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
      return json({ error: "Choose a valid date range." }, 400);
    }
    const shows = await radioShows({ lat, lng, radiusKm, from, to });
    return json({ shows });
  } catch (error) {
    return fail(error);
  }
}
