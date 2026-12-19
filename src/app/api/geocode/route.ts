import { geocodePlace } from "@/lib/geo";
import { fail, json } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (query.length < 2 || query.length > 180) {
      return json({ error: "Enter a city, address, or postal code." }, 400);
    }
    const hit = await geocodePlace(query);
    if (!hit) return json({ error: "That place could not be located." }, 404);
    return json(hit);
  } catch (error) {
    return fail(error);
  }
}
